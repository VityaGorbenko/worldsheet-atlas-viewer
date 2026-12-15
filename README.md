# Worldsheet Atlas viewer

[Open the GitHub Pages viewer](https://vityagorbenko.github.io/worldsheet-atlas-viewer/)

This repository contains the public viewer only. The interactive Atlas is retrieved from a private repository after GitHub authorizes the request.

For live access, choose a fine-grained token scoped to the private Atlas repository with only **Contents → Read-only** and GitHub’s required metadata access. Use the viewer on the official GitHub Pages address above. Never share tokens in issues or messages.

The viewer requests the current private file directly from the GitHub API over HTTPS. It checks for updates every 30 seconds while the tab is visible. Lock the viewer when finished. The token is held in memory and is never passed into the isolated Atlas frame.

The hosted planner is session-only. Export any personal tasks before locking or reloading. For persistent planning, download the offline copy from the private repository and use it in the same browser and file location.
