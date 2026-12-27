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

**Transcript:** place the words of the talk in a `details` element with the class `tx-transcript`, directly below the video. It opens without a script, and search engines can read it. Use the approved captions of the talk as the source, start a paragraph where the speaker pauses, and write sounds that matter in brackets. A person should check the text before it is published, because automatic captions often mistake names. Never summarise or improve what the speaker said.

**Keyboard:** Tab reaches the button, and Enter or Space plays or closes the video. The next Tab enters the player.

**Reduced motion:** the picture brightens without growing.

_Intentional addition: the portal has no video, so we designed this for the public site._
