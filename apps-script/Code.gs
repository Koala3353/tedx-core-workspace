/**
 * TEDxAteneodeManilaU Core Workspace mail relay.
 *
 * Called only by the Supabase email-adapter function. Every POST is signed:
 *   POST <web app url>?ts=<unix seconds>&sig=<hex HMAC-SHA256(HMAC_SECRET, ts + '.' + rawBody)>
 *   body: {"v":1,"action":"send"|"health","type":...,"jobId":...,"to":...,"subject":...,"text":...,"html"?:...,"replyTo"?:...,"ts":...,"nonce":...}
 * type "developer_message" (from the developer-message function) needs replyTo and is limited to 5 per sender per hour.
 * Apps Script cannot read request headers, so the signature travels in the query string.
 * Every handled request answers HTTP 200 with JSON {outcome: ...}; the caller reads the outcome, never the status.
 *
 * Script Properties (Project Settings -> Script properties):
 *   HMAC_SECRET  required, the value printed once by scripts/setup-reminders.sh
 *   NO_REPLY     optional, 'true' or 'false'; defaults to true on Google Workspace accounts, false on @gmail.com
 *   NOTIFICATION_DISPATCH_SECRET, EMAIL_DISPATCH_SECRET
 *                printed once by scripts/rotate-dispatch-secrets.sh; used by runReminders()
 *   TELEGRAM_DISPATCH_SECRET
 *                optional, the same value as the Supabase secret of that name; runReminders() also sends
 *                Telegram alerts once it is set (see email-previews/round10/NOTIFICATIONS-SETUP.md)
 *
 * Reminders: runReminders() calls the dispatch-notifications, email-adapter and dispatch-telegram functions,
 * then updates the shared Google Calendar (calendar-sync, signed with HMAC_SECRET), from a time-driven trigger
 * every 15 minutes. Run installReminderTrigger() once from the editor to set it up.
 */

var SENDER_NAME = 'TEDxAteneodeManilaU Core Workspace';
var ALLOWED_RECIPIENT = /^[a-z0-9.!#$%&'*+\/=?^_`{|}~-]+@student\.ateneo\.edu$/;
var JOB_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
var CLOCK_WINDOW_SECONDS = 300;
var DEDUPE_SECONDS = 21600; // 6 hours, the CacheService maximum
var MAX_BODY = 65536;
// Reply-To may be any ordinary address (guests are not always on the school domain); it is a header, not a recipient.
var REPLY_TO = /^[A-Za-z0-9.!#$%&'*+\/=?^_`{|}~-]+@[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)+$/;
var DEVELOPER_MESSAGES_PER_WINDOW = 5;
var DEVELOPER_WINDOW_SECONDS = 3600;

function doGet() {
  return ContentService.createTextOutput('ok').setMimeType(ContentService.MimeType.TEXT);
}

function doPost(e) {
  var result;
  try {
    result = handle_(e);
  } catch (err) {
    result = { outcome: 'failed', error: 'internal' };
  }
  return ContentService.createTextOutput(JSON.stringify(result)).setMimeType(ContentService.MimeType.JSON);
}

function handle_(e) {
  var secret = PropertiesService.getScriptProperties().getProperty('HMAC_SECRET');
  if (!secret || secret.length < 32) return { outcome: 'failed', error: 'unconfigured' };

  var params = (e && e.parameter) || {};
  var body = e && e.postData && typeof e.postData.contents === 'string' ? e.postData.contents : '';
  var ts = String(params.ts || '');
  var sig = String(params.sig || '').toLowerCase();
  if (!/^\d{10}$/.test(ts) || !/^[0-9a-f]{64}$/.test(sig) || !body || body.length > MAX_BODY) {
    return { outcome: 'failed', error: 'denied' };
  }
  if (Math.abs(Math.floor(Date.now() / 1000) - Number(ts)) > CLOCK_WINDOW_SECONDS) {
    return { outcome: 'failed', error: 'denied' };
  }
  var expected = hex_(Utilities.computeHmacSha256Signature(ts + '.' + body, secret, Utilities.Charset.UTF_8));
  if (!sameText_(expected, sig)) return { outcome: 'failed', error: 'denied' };

  var message;
  try {
    message = JSON.parse(body);
  } catch (err) {
    return { outcome: 'failed', error: 'invalid' };
  }
  if (!message || message.v !== 1 || String(message.ts) !== ts || typeof message.nonce !== 'string' ||
      message.nonce.length < 16 || message.nonce.length > 64) {
    return { outcome: 'failed', error: 'invalid' };
  }

  var cache = CacheService.getScriptCache();
  var nonceKey = 'nonce:' + message.nonce;
  if (cache.get(nonceKey)) return { outcome: 'failed', error: 'replay' };
  cache.put(nonceKey, '1', CLOCK_WINDOW_SECONDS * 2);

  if (message.action === 'health') {
    return { outcome: 'ok', remaining: MailApp.getRemainingDailyQuota() };
  }
  if (message.action !== 'send') return { outcome: 'failed', error: 'invalid' };
  return send_(message, cache);
}

function send_(message, cache) {
  var to = typeof message.to === 'string' ? message.to : '';
  var subject = typeof message.subject === 'string' ? message.subject : '';
  var text = typeof message.text === 'string' ? message.text : '';
  var html = typeof message.html === 'string' ? message.html : null;
  var replyTo = typeof message.replyTo === 'string' ? message.replyTo : null;
  if (typeof message.jobId !== 'string' || !JOB_ID.test(message.jobId)) return { outcome: 'failed', error: 'invalid' };
  if (to.length > 254 || !ALLOWED_RECIPIENT.test(to)) return { outcome: 'failed', error: 'recipient' };
  if (!subject || subject.length > 200 || /[\r\n]/.test(subject) || !text || text.length > 20000 ||
      (html !== null && html.length > 50000) || (replyTo !== null && (replyTo.length > 254 || !REPLY_TO.test(replyTo)))) {
    return { outcome: 'failed', error: 'invalid' };
  }

  var lock = LockService.getScriptLock();
  if (!lock.tryLock(20000)) return { outcome: 'retry', delay: 60 };
  try {
    var jobKey = 'job:' + message.jobId;
    if (cache.get(jobKey)) return { outcome: 'accepted', id: message.jobId, duplicate: true };
    // Messages to the developer are capped per sender so one person cannot flood the inbox or the quota.
    var limitKey = null, limit = null;
    if (message.type === 'developer_message') {
      if (replyTo === null) return { outcome: 'failed', error: 'invalid' };
      limitKey = 'devmsg:' + replyTo.toLowerCase();
      limit = JSON.parse(cache.get(limitKey) || 'null') || { n: 0, until: Date.now() + DEVELOPER_WINDOW_SECONDS * 1000 };
      if (limit.until <= Date.now()) limit = { n: 0, until: Date.now() + DEVELOPER_WINDOW_SECONDS * 1000 };
      if (limit.n >= DEVELOPER_MESSAGES_PER_WINDOW) {
        return { outcome: 'retry', delay: Math.max(60, Math.ceil((limit.until - Date.now()) / 1000)), error: 'limited' };
      }
    }
    if (MailApp.getRemainingDailyQuota() < 1) return { outcome: 'quota' };

    var options = { name: SENDER_NAME };
    if (noReply_()) options.noReply = true;
    if (html !== null) withPictures_(options, html);
    if (replyTo !== null) options.replyTo = replyTo;
    MailApp.sendEmail(to, subject, text, options);
    cache.put(jobKey, '1', DEDUPE_SECONDS);
    if (limitKey) {
      limit.n += 1;
      cache.put(limitKey, JSON.stringify(limit), Math.max(1, Math.ceil((limit.until - Date.now()) / 1000)));
    }
    return { outcome: 'accepted', id: message.jobId, remaining: MailApp.getRemainingDailyQuota() };
  } catch (err) {
    var reason = String((err && err.message) || err);
    if (/too many times|quota|limit exceeded/i.test(reason)) return { outcome: 'quota' };
    if (/invalid email|recipient/i.test(reason)) return { outcome: 'failed', error: 'recipient' };
    return { outcome: 'retry', delay: 300 };
  } finally {
    lock.releaseLock();
  }
}

// Pictures. The email HTML carries two versions between comments: <!--art--> parts that point at an attached
// picture (src="cid:topdue") and <!--plain--> parts that replace them. The pictures are attached to the message,
// so mail apps load nothing from the web. If any picture cannot be fetched, the plain version is sent instead.
var ART_URL = 'https://koala3353.github.io/tedx-core-workspace/email/';
var ART_NAMES = ['due', 'late', 'assigned', 'review', 'news', 'event', 'week', 'update', 'welcome', 'phone', 'bell',
  'telegram', 'code', 'report'];

function withPictures_(options, html) {
  var images = pictures_(html);
  if (!images) {
    options.htmlBody = html.replace(/<!--art-->[\s\S]*?<!--\/art-->/g, '').replace(/<!--\/?plain-->/g, '');
    return;
  }
  options.htmlBody = html.replace(/<!--plain-->[\s\S]*?<!--\/plain-->/g, '').replace(/<!--\/?art-->/g, '');
  options.inlineImages = images;
}

function pictures_(html) {
  var found = html.match(/src="cid:[a-z]{2,20}"/g);
  if (!found) return null;
  var cache = CacheService.getScriptCache(), images = {};
  try {
    for (var i = 0; i < found.length; i++) {
      var name = found[i].slice(9, -1);
      // "topdue" is the header with the logo in it. The older pictures ("due" and "logo") still work for emails already on their way.
      if (name !== 'logo' && ART_NAMES.indexOf(name.replace(/^top/, '')) === -1) return null;
      if (images[name]) continue;
      var type = name === 'logo' ? 'image/png' : 'image/jpeg', file = name + (name === 'logo' ? '.png' : '.jpg');
      var saved = cache.get('art1:' + name);
      if (!saved) {
        var response = UrlFetchApp.fetch(ART_URL + file, { muteHttpExceptions: true });
        if (response.getResponseCode() !== 200) return null;
        saved = Utilities.base64Encode(response.getContent());
        if (saved.length < 100000) cache.put('art1:' + name, saved, 21600);
      }
      images[name] = Utilities.newBlob(Utilities.base64Decode(saved), type, file);
    }
  } catch (err) {
    return null;
  }
  return images;
}

function noReply_() {
  var configured = PropertiesService.getScriptProperties().getProperty('NO_REPLY');
  if (configured === 'true') return true;
  if (configured === 'false') return false;
  var owner = Session.getEffectiveUser().getEmail() || '';
  return owner !== '' && !/@(gmail|googlemail)\.com$/i.test(owner);
}

function hex_(bytes) {
  var out = '';
  for (var i = 0; i < bytes.length; i++) {
    var value = bytes[i] < 0 ? bytes[i] + 256 : bytes[i];
    out += (value < 16 ? '0' : '') + value.toString(16);
  }
  return out;
}

function sameText_(a, b) {
  if (a.length !== b.length) return false;
  var difference = 0;
  for (var i = 0; i < a.length; i++) difference |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return difference === 0;
}

var FUNCTIONS_URL = 'https://wyurosneoxfqqrrvstke.supabase.co/functions/v1';
// Steps in the same round run at the same time. Email and Telegram wait for dispatch-notifications, which queues
// what they send; the calendar does not depend on it. Email and Telegram send nothing overnight, so then they
// only check in every 30 minutes (the reminders_stalled alert in ops-report warns after 45).
// TELEGRAM_DISPATCH_SECRET is optional: until it is set (no bot yet), the Telegram step is skipped quietly.
var REMINDER_ROUNDS = [
  [
    { fn: 'dispatch-notifications', header: 'x-notification-dispatch-secret', property: 'NOTIFICATION_DISPATCH_SECRET' },
    { fn: 'calendar-sync', signed: true, property: 'HMAC_SECRET' }
  ],
  [
    { fn: 'email-adapter', header: 'x-email-dispatch-secret', property: 'EMAIL_DISPATCH_SECRET', restsAtNight: true },
    { fn: 'dispatch-telegram', header: 'x-telegram-dispatch-secret', property: 'TELEGRAM_DISPATCH_SECRET', optional: true, restsAtNight: true }
  ]
];

/** One reminder run, called by the time trigger every 15 minutes. */
function runReminders() {
  var secrets = PropertiesService.getScriptProperties().getProperties();
  var resting = restingNow_(new Date());
  REMINDER_ROUNDS.forEach(function (round) {
    var steps = round.filter(function (step) {
      if (step.restsAtNight && resting) return false;
      if (secrets[step.property]) return true;
      if (!step.optional) console.warn(step.property + ' is not set in Script properties; skipping ' + step.fn);
      return false;
    });
    if (!steps.length) return;
    try {
      var started = Date.now();
      var responses = UrlFetchApp.fetchAll(steps.map(function (step) { return stepRequest_(step, secrets[step.property]); }));
      var took = Date.now() - started;
      responses.forEach(function (response, i) {
        var line = steps[i].fn + ' HTTP ' + response.getResponseCode() + ': ' + response.getContentText().slice(0, 300);
        if (response.getResponseCode() === 200) console.log(line); else console.error(line);
      });
      console.log('Round took ' + took + ' ms');
    } catch (error) {
      // One unreachable address fails the whole round, but every function claims its work, so the next run catches up.
      console.error(steps.map(function (step) { return step.fn; }).join(', ') + ' failed: ' + error);
    }
  });
}

/** 21:00 to 08:00 Manila, except the first run of each half hour. */
function restingNow_(now) {
  var clock = Utilities.formatDate(now, 'Asia/Manila', 'H:m').split(':').map(Number);
  return (clock[0] >= 21 || clock[0] < 8) && clock[1] % 30 >= 15;
}

function stepRequest_(step, secret) {
  if (step.signed) return signedRequest_(step.fn, secret, { kind: step.fn });
  var headers = {};
  headers[step.header] = secret;
  return { url: FUNCTIONS_URL + '/' + step.fn, method: 'post', headers: headers, muteHttpExceptions: true };
}

/** A request signed with HMAC_SECRET: ?ts=<unix seconds>&sig=hex(HMAC-SHA256(secret, ts + '.' + body)). */
function signedRequest_(fn, secret, fields) {
  var ts = String(Math.floor(Date.now() / 1000));
  fields.v = 1;
  fields.ts = ts;
  var body = JSON.stringify(fields);
  var sig = hex_(Utilities.computeHmacSha256Signature(ts + '.' + body, secret, Utilities.Charset.UTF_8));
  return { url: FUNCTIONS_URL + '/' + fn + '?ts=' + ts + '&sig=' + sig, method: 'post', contentType: 'application/json', payload: body, muteHttpExceptions: true };
}

/** Run once from the editor (Run > installReminderTrigger). Replaces any earlier reminder trigger. */
function installReminderTrigger() {
  ScriptApp.getProjectTriggers().forEach(function (trigger) {
    if (trigger.getHandlerFunction() === 'runReminders') ScriptApp.deleteTrigger(trigger);
  });
  ScriptApp.newTrigger('runReminders').timeBased().everyMinutes(15).create();
  console.log('Reminder trigger installed: runReminders every 15 minutes.');
}

/**
 * Owner reports. sendDailyReport() emails a daily summary (usage, work, bugs, system health) and
 * checkUrgent() emails only when something needs attention. Both ask the Supabase ops-report function
 * for the content, signed the same way the relay checks its callers: POST ?ts=&sig=hex(HMAC_SHA256(
 * HMAC_SECRET, ts + '.' + body)) with a one-time nonce. The recipient is fixed here and is not the
 * student-only ALLOWED_RECIPIENT used for relay sends.
 * Run installReportTriggers() once from the editor (daily at 7-8 AM Manila, urgent check every 15 minutes).
 */
var REPORT_TO = 'brigadokeene@gmail.com';
var URGENT_REPEAT_MS = 6 * 3600 * 1000; // an alert that stays open is emailed again after 6 hours
var URGENT_STATE_PROPERTY = 'REPORT_URGENT_STATE';
var REPORT_FAILURES_PROPERTY = 'REPORT_FAILURES';
var REPORT_HANDLERS = ['sendDailyReport', 'checkUrgent'];

/** Daily summary email. Called by the daily time trigger; safe to run by hand. */
function sendDailyReport() {
  var result = requestReport_('daily');
  if (!result.ok) {
    sendReportMail_('TEDx Core daily report: could not be generated',
      'The ops-report function did not answer (' + result.error + ').\n\nCheck the function logs: ' +
      'https://supabase.com/dashboard/project/wyurosneoxfqqrrvstke/functions\n', null);
    return;
  }
  var email = result.reply.email;
  sendReportMail_(email.subject, email.text, email.html);
}

/** Urgent check. Called every 15 minutes; emails only for new alerts or ones still open after 6 hours. */
function checkUrgent() {
  var props = PropertiesService.getScriptProperties();
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(30000)) return;
  try {
    var state = JSON.parse(props.getProperty(URGENT_STATE_PROPERTY) || '{}') || {};
    var now = Date.now();
    var result = requestReport_('urgent');
    var alerts, email;
    if (result.ok) {
      props.setProperty(REPORT_FAILURES_PROPERTY, '0');
      alerts = result.reply.alerts;
      email = result.reply.email;
    } else {
      // One failed call can be a cold start or a blip; two in a row (30 minutes) is worth an email.
      var failures = Number(props.getProperty(REPORT_FAILURES_PROPERTY) || '0') + 1;
      props.setProperty(REPORT_FAILURES_PROPERTY, String(failures));
      if (failures < 2) return;
      alerts = [{ key: 'report_unreachable', severity: 'critical', title: 'The ops-report function is not answering' }];
      email = {
        subject: 'URGENT: TEDx Core: the ops-report function is not answering',
        text: 'checkUrgent could not get a report ' + failures + ' times in a row (' + result.error + ').\n' +
          'Urgent checks are blind until this is fixed. Check the function logs and that ops-report is deployed:\n' +
          'https://supabase.com/dashboard/project/wyurosneoxfqqrrvstke/functions\n\n' +
          'MailApp quota left today: ' + MailApp.getRemainingDailyQuota() + '\n',
        html: null
      };
    }

    var next = {};
    var due = false;
    alerts.forEach(function (alert) {
      var id = alert.key + ':' + alert.severity;
      var last = typeof state[id] === 'number' ? state[id] : 0;
      if (!last || now - last >= URGENT_REPEAT_MS) due = true;
      next[id] = last;
    });
    if (due && email) {
      sendReportMail_(email.subject, email.text, email.html);
      Object.keys(next).forEach(function (id) { next[id] = now; });
    } else if (!alerts.length && Object.keys(state).length) {
      sendReportMail_('TEDx Core: all clear', 'The problems in the last urgent alert are resolved. Nothing needs attention now.\n' +
        'https://koala3353.github.io/tedx-core-workspace/\n', null);
    }
    props.setProperty(URGENT_STATE_PROPERTY, JSON.stringify(next));
  } finally {
    lock.releaseLock();
  }
}

/** Run once from the editor. Replaces earlier report triggers; leaves the runReminders trigger alone. */
function installReportTriggers() {
  ScriptApp.getProjectTriggers().forEach(function (trigger) {
    if (REPORT_HANDLERS.indexOf(trigger.getHandlerFunction()) !== -1) ScriptApp.deleteTrigger(trigger);
  });
  ScriptApp.newTrigger('sendDailyReport').timeBased().everyDays(1).atHour(7).nearMinute(0).inTimezone('Asia/Manila').create();
  ScriptApp.newTrigger('checkUrgent').timeBased().everyMinutes(15).create();
  console.log('Report triggers installed: sendDailyReport daily at 7-8 AM Manila, checkUrgent every 15 minutes, to ' + REPORT_TO + '.');
}

function requestReport_(kind) {
  var secret = PropertiesService.getScriptProperties().getProperty('HMAC_SECRET');
  if (!secret || secret.length < 32) return { ok: false, error: 'HMAC_SECRET not set' };
  var response;
  try {
    var request = signedRequest_('ops-report', secret, { kind: kind, nonce: Utilities.getUuid(), mailQuota: MailApp.getRemainingDailyQuota(), pictures: true });
    response = UrlFetchApp.fetch(request.url, request);
  } catch (err) {
    return { ok: false, error: 'network: ' + String((err && err.message) || err).slice(0, 120) };
  }
  var code = response.getResponseCode();
  if (code !== 200) return { ok: false, error: 'HTTP ' + code + ' ' + response.getContentText().slice(0, 120) };
  var reply;
  try { reply = JSON.parse(response.getContentText()); } catch (err) { return { ok: false, error: 'invalid JSON' }; }
  if (!reply || reply.ok !== true || reply.kind !== kind || !Array.isArray(reply.alerts)) return { ok: false, error: 'invalid reply' };
  var email = reply.email;
  if (email !== null && (!email || typeof email.subject !== 'string' || !email.subject || email.subject.length > 200 ||
      /[\r\n]/.test(email.subject) || typeof email.text !== 'string' || email.text.length > 100000 ||
      typeof email.html !== 'string' || email.html.length > 100000)) {
    return { ok: false, error: 'invalid email' };
  }
  if (kind === 'daily' && email === null) return { ok: false, error: 'empty report' };
  return { ok: true, reply: reply };
}

function sendReportMail_(subject, text, html) {
  if (MailApp.getRemainingDailyQuota() < 1) { console.warn('MailApp quota exhausted; report not sent: ' + subject); return; }
  var options = { name: SENDER_NAME };
  if (html) withPictures_(options, html);
  MailApp.sendEmail(REPORT_TO, subject, text, options);
}
