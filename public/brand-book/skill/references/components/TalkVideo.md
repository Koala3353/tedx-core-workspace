# TalkVideo

The talk video shows a clean picture with a play button below it, and it loads the player from YouTube only after someone presses play.

Loading the player late keeps the page fast and means that YouTube receives nothing about a visitor who does not watch. The picture brightens slightly when the button is hovered over or focused. The button then becomes "Close video", which removes the player and stops the sound.

**What you provide:** a still image inside `.tx-video__frame` with alternative text, the talk title, the speaker and the photographer, then `TEDxStage.talkVideo(el, { id, title, start })`. The `id` is the 11 characters after `v=` in the YouTube address.

**Rules**
- Talks must be on TED's TEDx YouTube channel, so never host the file or link to another upload.
- Never place text, a logo or a play icon on the picture. That is why the button sits below it.
- Captions are switched on where the talk has them, so check that the talk has captions before you publish the page.
- Do not start a video by itself, and do not edit or crop one.
- If your site has a content security policy, allow frames from `https://www.youtube-nocookie.com`.

**Keyboard:** Tab reaches the button, and Enter or Space plays or closes the video. The next Tab enters the player.

**Reduced motion:** the picture brightens without growing.

_Intentional addition: the portal has no video, so we designed this for the public site._

## Working markup

```html
<div class="tx-frame" style="width:100%;max-width:680px;box-sizing:border-box">
  <figure class="tx-video" id="talk">
    <div class="tx-video__frame"><img src="stage/seats.webp" width="1600" height="900" alt="Placeholder picture of an empty stage, seen from the seats"></div>
    <figcaption class="tx-video__bar">
      <div class="tx-video__txt"><h3>Talk title</h3><p>Speaker name, 12 minutes. Photograph by Photographer name.</p></div>
      <button class="tx-btn tx-btn--inverse tx-video__play" type="button"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M7 5l12 7-12 7z"/></svg><span>Play talk</span></button>
    </figcaption>
  </figure>
  <p class="tx-cap">The picture is a placeholder, and this preview does not load a real video.</p>
</div>
<script>
/* On your site, pass the id from the YouTube address instead:
   TEDxStage.talkVideo('#talk', { id: 'YOUTUBE_ID', title: 'Talk title, Speaker name' }); */
TEDxStage.talkVideo('#talk', { embed: function () {
  var d = document.createElement('div'); d.style.cssText = 'display:grid;place-items:center;background:#000;color:#d6d6d2;padding:24px;box-sizing:border-box;text-align:center';
  d.textContent = 'The YouTube player appears here on the event website.'; return d;
} });
</script>
```
