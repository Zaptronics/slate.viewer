# Slate Viewer 0.57.0

- **Convert to Markdown makes a fresh conversion.** The converter keeps getting better, so converting a PDF, Word, PowerPoint or Excel file now asks for a new conversion every time, shows the file as converting while it runs, and saves the Markdown when it's done. Pictures and other files that can't be converted say so.
- **Converting a file you dropped in again works.** When the earlier original is already in assets/, you're asked once about both files, and replacing them no longer fails with "Destination exists". The earlier versions stay in the space's history.
- **You're told when a conversion fails.** A message says why in plain words (the converter wasn't answering, the file is scanned pages, it took too long) and what to try.
- **A dropped file looks busy from the start.** A PDF you drop shows as converting from the moment it's stored until its Markdown is ready, with no quiet gap.
- **Less asking in the background.** The website no longer checks what's happening in the space every 3 seconds when nothing is.
- **Front matter gives a page its title.** A document that starts with front matter (settings between two --- lines) and has no # heading now shows its title, or else its subject, as the heading in Preview and in Document Nav. In Edit the front matter folds into one quiet Properties line; click it to see and change the settings (Slate 0.28.0).
