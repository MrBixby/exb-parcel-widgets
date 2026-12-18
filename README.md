# Parcel widgets for ArcGIS Experience Builder

Two custom widgets for ArcGIS Enterprise 12.0 (Experience Builder 1.18):

- **Public Notification** finds parcels within a distance of a property or drawn area, then exports mailing labels (PDF) or a list (CSV). Labels can go to the owner, the property, the current resident, or the owner and current resident.
- **Parcel Report** makes a printable PDF with a map and parcel details. Values and legal description, the current map view, a multi-parcel summary with totals, and a legend are optional. The legend lists only what shows in the map picture (layers that are on and drawn at that scale, and only the categories inside the picture), using the web map's own symbols. The report's parcels can also be labeled on the map at any scale (parcel number, property address, or both, set in the widget settings); the labels exist only while the map picture is taken.

Normal upkeep is done in the Experience Builder editor and needs no code.

## Publish (once)

1. Put this folder in a GitHub repository owned by the county, not by one person. In **Settings > Pages**, deploy from the `main` branch, `/docs` folder.
   Any public HTTPS web server also works if it allows cross-origin requests and serves `.json` files.
2. Open both addresses below and check that each shows JSON:
   - `https://<account>.github.io/<repo>/widgets/public-notification/manifest.json`
   - `https://<account>.github.io/<repo>/widgets/parcel-report/manifest.json`
3. In the Enterprise portal, as an administrator, do this for each address: **Content > My content > New item > Application > Experience Builder widget**.
4. Share both items with the same audience as the app. A public app needs public widget items.

The portal stores only the address. If the files move, the widgets stop working until the items are updated. Keep the `widgets/` folder in the address.

## Set up an app

1. In Experience Builder, add a Map widget and choose the parcel web map.
2. Add each widget from the custom widgets list.
3. In the widget's settings, choose the map, then the parcel layer.
4. Check the field lists. The defaults match the 2026 parcel layer.

5. Choose an icon for each widget: select it, then click the icon beside its name at the top of the settings. Otherwise Experience Builder 1.18 shows a circled x once the app is saved and reopened.

Parcel Report settings also cover which items print, their order and labels, which ones are totaled, the title, tax year, logo and disclaimer.

## Yearly parcel update

1. Add the new parcel layer to the web map.
2. In **both** widgets, choose the new layer. Fields with the same names carry over, and capitals do not matter.
3. If a widget shows "This widget needs updating", choose the fields it lists. In Parcel Report, check both **Parcel and address fields** and **Report contents**.
4. In Parcel Report, change **Tax year**. It sets the years printed in labels such as "2026 SEV". It does not change the data.
5. Make a report and a label sheet for a parcel you know, and compare them with the layer. Then publish the app.
6. Remove the old layer from the web map last.

## Change the logo

Enter an image address in **Logo image address**. The image must be public, and its server must allow cross-origin requests.
To change the built-in logo, replace `widgets-src/parcel-report/src/runtime/assets/logo.png` and rebuild.

## Print labels

Labels fit 1 x 2-5/8 in sheets, 30 per page. Print at 100% or "Actual size". Test on plain paper first. **Start at label** finishes a partly used sheet.

## Change the code

Source is in `widgets-src/`. `docs/` is generated, so do not edit it by hand. Node.js is required.

    npm install
    npm run build
    npm test

Commit and push `docs/`. Apps pick up the new version without registering the widgets again. Browsers may keep the old one for a short time.

A widget's `config.json` holds the starting settings for newly added widgets. Widgets already in an app keep their own settings.

`npm run preview` opens both widgets in a Chrome window so you can try them before publishing. Files you create go to your Downloads folder.

`npm run test:portal` checks that the settings load in the portal's editor page, then runs both widgets in the portal's real Experience Builder runtime, using local Chrome. It writes nothing to the portal. It saves real owner names and addresses to `test/out/`, which Git ignores. It uses the 2025 and 2026 parcel layers, so update the addresses in `test/` when those are retired.

## After an Enterprise upgrade

Open the app and make one report and one label sheet. If a widget does not load, check the release notes for custom widget changes, then rebuild.
