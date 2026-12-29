# Social preview

| File | Use |
| --- | --- |
| `social-preview.svg` | Source, 1280 × 640. Image and typeface are embedded. |
| `social-preview.png` | Rendered version for GitHub, under 1 MB. |

The Earth is a capture of the app's own 3D scene. The lines along the lower edge are streamlines of a NOAA GFS 10 m wind field over the North Atlantic.

## Render the PNG

Any Chromium browser can do it. Run this in the repository root and replace `chrome` with the path of your browser if needed:

```bash
chrome --headless=new --hide-scrollbars --window-size=1280,640 --screenshot="$PWD/docs/branding/social-preview.png" "file://$PWD/docs/branding/social-preview.svg"
```

On Windows (PowerShell):

```powershell
& "C:\Program Files\Google\Chrome\Application\chrome.exe" --headless=new --hide-scrollbars --window-size=1280,640 --screenshot="$PWD\docs\branding\social-preview.png" "$PWD\docs\branding\social-preview.svg"
```

## Upload it

Open the repository on GitHub, go to **Settings → General → Social preview**, choose **Edit → Upload an image** and select `social-preview.png`.
