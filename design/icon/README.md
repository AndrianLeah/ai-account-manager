# AI Account Manager icon

The hermit crab changes shells just as the user switches accounts. Coral `#f95761` surrounds the ink `#0b0b0c` and ivory `#efe9dc` drawing.

<p>
<img src="linux/hicolor/16x16/apps/ai-account-manager.png" width="16" alt="16 px">
<img src="linux/hicolor/24x24/apps/ai-account-manager.png" width="24" alt="24 px">
<img src="linux/hicolor/32x32/apps/ai-account-manager.png" width="32" alt="32 px">
<img src="linux/hicolor/48x48/apps/ai-account-manager.png" width="48" alt="48 px">
<img src="linux/hicolor/64x64/apps/ai-account-manager.png" width="64" alt="64 px">
<img src="linux/hicolor/96x96/apps/ai-account-manager.png" width="96" alt="96 px">
<img src="linux/hicolor/128x128/apps/ai-account-manager.png" width="128" alt="128 px">
</p>

## Artwork

[The VectorCraft document](icon.vectorcraft) holds six editable artboards. Each uses a 512 × 512 coordinate system. The first artboard supplies the detailed drawing and the source variants.

| Artboard | Display size               | Drawing                                      |
| -------- | -------------------------- | -------------------------------------------- |
| 1        | [128–1024 px](icon.svg)    | Full engraving                               |
| 2        | [64–96 px](icon-64-96.svg) | Curved hatching with wider gaps              |
| 3        | [48 px](icon-48.svg)       | Spots on the claws and a few contour lines   |
| 4        | [32–40 px](icon-small.svg) | Shell grooves and distinct leg joints        |
| 5        | [20–24 px](icon-20-24.svg) | Broad ivory shapes and the main shell ridges |
| 6        | [16 px](icon-16.svg)       | Silhouette drawn on a 16 × 16 grid           |

## Exports

- [Windows](windows/ai-account-manager.ico) holds ten sizes from 16 to 256 px.
- [macOS](macos/ai-account-manager.icns) holds eleven images including Retina sizes. The [1024 px tile](macos/ai-account-manager-1024.png) has a 100 px margin on each side. The smallest icon uses its full grid.
- [Linux](linux/hicolor/) contains eleven PNG sizes and a scalable SVG.
- [Source variants](source/) include a centred tile with a margin, a square background for masking and the crab alone on transparency. Each comes as SVG and 1024 px PNG.
- [Tauri](../../src-tauri/icons/) uses copies of the ICO, ICNS and 32, 128, 256 and 512 px PNGs.
- [The window](../../ui/icon/) uses the 20 px drawing in its bar, and the full crab without its tile everywhere else.

## Rebuild

Edit the artboards in VectorCraft. Keep their order and the name of the Coral background path. From the repository root, with the npm dependencies installed, run `node design/icon/build.mjs`. Set `VECTORCRAFT_CLI` if VectorCraft is installed outside its default Windows folder. The script exports the artboards and rebuilds the platform files. Building the app uses the saved files directly.
