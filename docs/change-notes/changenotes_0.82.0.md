# Slate Viewer 0.82.0

- **"Live" means someone is editing with you.** A window in reading view leaves the live copy, so the green mark and the cursors show only the people editing; turn Editing on and you join again at once.
- **No ghost of yourself.** Turning Autosave back on while a save reloaded the file could join the live copy twice, and the extra copy showed as a second cursor with your own name for a minute. Closing a tab now leaves the live copy at once.
- **Autosave back on asks like Save.** When someone saved while you had a private draft, turning Autosave on asks Review Changes / Merge and Save / Save Over It, the same question as saving the draft.
- **One question when you leave a page on the website.** Changes kept on the server (autosave or your private draft) need none; otherwise only the browser's own "Leave site?" shows, not Collumii's question after it.
- **Forward after Settings.** Opening Settings starts a new step in the browser's history, which drops the pages that were ahead, so Forward now greys out instead of staying clickable and doing nothing.
