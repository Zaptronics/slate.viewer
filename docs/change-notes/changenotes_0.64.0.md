# Slate Viewer 0.64.0

- **Grid cards on dashboards.** A dashboard card with `show: grid` is a table you can browse: a page at a time, sorted by any column you click, with a search box and a drop-down for each filter column. With `sql:` the server does the paging, so even big tables stay quick; with `source:` it pages the first 500 rows of a folder or CSV file.
- **Dashboards for everyone.** On a space shared on the web, SQL cards and grids now show for visitors who aren't signed in, as other cards already did.
- **Organisation database rules.** A space's Data sources page in Settings says when its organisation has turned databases off, capped their size, or limited what agents may change.
