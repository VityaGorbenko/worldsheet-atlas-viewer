# Worldsheet Atlas viewer

[Open the GitHub Pages viewer](https://vityagorbenko.github.io/worldsheet-atlas-viewer/)

This repository contains the public viewer only. The interactive Atlas is retrieved from a private repository after GitHub authorizes the request.

Use a fine-grained GitHub token scoped to the private Atlas repository. Choose **Contents → Read-only** for branch activity. To include review status and coordination reports, also allow **Pull requests → Read-only** and **Issues → Read-only**. No write or Actions permission is needed.

The viewer reads GitHub when you open the Atlas and when you press **Refresh**. It has no polling timer and never dispatches a GitHub workflow. The time at the top shows the last successful refresh. If GitHub cannot return a complete update, the previous view remains available with a warning.

The token is held in this tab's memory and goes only to GitHub's API. The sandboxed document receives read results through a dedicated message channel. The viewer restricts these requests to specific read endpoints on the selected private repository. Use **Lock** when finished. Never share a token in issues or messages.

The hosted planner is session-only. Export tasks before locking or reloading the browser. The **Refresh** button keeps the current session. For persistent planning, download the saved offline copy and use it in the same browser and file location.
