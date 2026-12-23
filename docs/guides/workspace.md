# Using STLA-TDM

**English** · [简体中文](workspace.zh-CN.md) · [Download and first sign-in](../../README.md)

## Find a test and download its files

1. Open the project from **Overview**. Search by vehicle identifier, test name or filename. Press **Esc** to return to the project.
2. Open the record. Select one attachment to download the original, or several to download a ZIP. **Record history** shows published changes. The person who submitted the test can change its validity.
3. To browse by date, open **Test records**. The newest tests come first, including records marked invalid. Click the date heading to reverse the order. Drag a column divider to resize it or double-click to reset it.
4. In any other data heading, check existing values and choose **Apply**. Select multiple values per column and combine columns. Long lists support search and empty cells appear as **(Blank)**. **Column settings** and **Export to Excel** are above the table. Export covers all matching pages. Templates save fields, language and filters in this browser.

Select a published PNG, JPEG, WebP, TXT, LOG or CSV filename to preview it in the workspace. CSV opens as text. Large text previews show the first 2 MB. Download the original when the preview is unavailable or incomplete.

## Where should I put a file?

- **Files from a test** belong with the record. Choose **Test records → New record**, enter the vehicle identifier and test name, then save. Once published, open the record and choose **Files → Add files**. You can also find originals under **Test data** in **Project files**, unless someone moved them or renamed the folder.
- **Files for the whole project**, such as a test plan, go in **Project files**. Open a folder and select **Add files**, or drag files from File Explorer into the right pane. If the project has no folders, create one first, then add the files.

Press **Space** on a file row to select it. Use the row menu to download or move a published file. Moving it changes where it appears in the app. The original stays in place on the shared drive. You can still read and download files in archived projects.

## Why can't my colleague see my test?

Check the message on the record. If it was saved only on this computer, open **Settings → Shared drive** and check the connection. STLA-TDM retries automatically when the connection returns or another writer finishes. While disconnected, you can search locally saved records, but file search needs the shared drive.

If the record is visible but an attachment is missing, check that its upload has finished.

## Organize your projects

- Right-click **Projects** or a project name and choose **New project**. You can also use **New project** in **Overview**. Choose an icon and optionally add a description. To browse activity, select the month heading, then the year if needed.
- Drag a project or focus it and press **Alt + ↑ / ↓** to reorder it. Your browser remembers the order for your account. Drag the sidebar edge or focus it and use **← / →** to resize it.
- Select **Projects** to highlight the group and show its list. Select it again to hide the list. The current page stays open until you choose a project.
- Select the Stellantis logo to collapse the sidebar and the double chevron to expand it. With the sidebar collapsed, select **Projects** to open the list. On a narrow screen, open navigation from the toolbar and press **Esc** to close it.
- Favorite a record from its menu and use the star above the table to view favorites. Open the record name to view or edit details. Select the file count to open attachments.

## Manage your account

Use the gear and choose **Settings → Personal account** to sign out. Expand **Local operation history** under **This computer** to review recent requests made by the signed-in account.

## Team administrators

- Choose **Team management → Join requests** below Projects in the sidebar to review a new computer. Use the search icon to find a member.
- While connected, choose **Project actions → Edit project** to change its name, description or icon. If someone else saved changes first, reopen the dialog and review them.
- You can send projects and published records to the recycle bin. To restore both, open **Settings → Recycle bin** and restore the project before any records deleted separately.
- Open **Settings → Data maintenance** and select **Back up now** to save team data, records and project files in a local ZIP file. Pause writes and allow enough free space. Copy the path after success. This pane reminds administrators after seven days. Unsynced drafts and share permissions are excluded.
- Choose a project under **File check**. Quick checks verify presence and size. Full checks also verify file contents.

## Upgrade on the same computer

1. Finish transfers. After the last STLA-TDM browser tab closes, the service waits 3 minutes (and lets active uploads or sync finish) before exiting automatically. To close it immediately, right-click the **STLA-TDM** tray icon and choose **Exit STLA-TDM** (or end `STLA-TDM.exe` in Windows Task Manager for older releases without a tray icon). Launching a newer executable while an older version is running also prompts to close the older version and start the new one. For older versions with a command window, close that window.
2. [Download the new version](https://github.com/yongkang2/STLA-TDM/releases/latest). Replace the old EXE in its folder or extract the ZIP and run `Install STLA-TDM.cmd` again.
3. Open the new version under the same Windows account. It reuses your account, device approval data, drafts and language preference. Original files stay on the shared drive.
