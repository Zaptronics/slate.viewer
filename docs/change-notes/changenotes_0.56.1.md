# Slate Viewer 0.56.1

- **Workflows reach the server.** Workflow buttons and the task check on the website asked the wrong address, so they always said there was nothing there. They now work: Publish Workflow, sending a form that starts a workflow, the task bar and the red dot for new tasks.
- **Picking a suggestion no longer throws an error.** Choosing a file name from a suggestion list (as in Folder Properties, Descriptions of what's inside) raised an error in the browser console. It doesn't any more.
- **Less asking for nothing.** The website used to ask every 5 seconds whether anything in the space had changed, and every 15 seconds what was going on in it. It now asks once and the server answers as soon as something changes, or after about 25 seconds if nothing does. The activity check runs every 45 seconds, and straight away when the space changes.
