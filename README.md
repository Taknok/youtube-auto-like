# YouTube Auto Like

## Presentation
A plugin that likes videos from channels you subscribe to, so you never forget to support your favorite content creators. No login required.

Available in the [Firefox Add-ons store](https://addons.mozilla.org/en/firefox/addon/youtube_auto_like/) 
The chrome extension is currently banned from the store ([old link](https://chrome.google.com/webstore/detail/youtube-auto-like/loodalcnddclgnfekfomcoiipiohcdim)).

## List functionality
You can restrict the addon actions to the creators of a custom list. To add a creator to your list, you need to be on a video page or the home page of a YouTube channel. Once there, the add button will appear, as shown below:

<img height="80em" alt="Image" src="https://github.com/user-attachments/assets/e6144c08-0d9c-45d1-b3d8-4ccf54e75bb3" />

Using the manage list feature, you can remove the creator from the list if necessary:

<img height="50em" alt="Image" src="https://github.com/user-attachments/assets/ce3f46d5-c367-427f-8c2e-b347803c171f" />

## Issues
You can report an issue [here](https://github.com/Taknok/youtube-auto-like/issues/new) and check the current [issues](https://github.com/Taknok/youtube-auto-like/issues).

## Internationalization

Do you know another language? _I sure don't._ Feel free to contribute with a [pull request](https://github.com/Taknok/youtube-auto-like/pulls), or grab [the JSON file](https://raw.githubusercontent.com/Taknok/youtube-auto-like/master/app/_locales/en/messages.json), translate it and [send it back to me](mailto:pg.developper.fr@gmail.com).

## Developers
The debug mode option can be displayed in the addon popup by entering the konami code while the addon popup is opened.<br>
[PR](https://github.com/Taknok/youtube-auto-like/pulls) are welcomed :)

### Local Firefox testing
Open `about:debugging` > **This Firefox** > **Load Temporary Add-on** and select `app/manifest.json`.

The source uses a separate development ID with its own initially empty counter and settings. The published add-on and its storage are not replaced. Disable the published add-on while testing to avoid both versions acting on YouTube.

### Devcontainer
Open the repository in a devcontainer to install the project's Node.js dependencies automatically. To package the production extension locally, run:

```sh
production_dir="$(node scripts/prepare-production.js)"
npx web-ext build --source-dir "$production_dir" --overwrite-dest --artifacts-dir dist
```

The release pipeline uses a production-ID copy for the GitHub ZIP and Firefox submission. After Firefox publishing succeeds, it updates the `amo` branch with the exact source used for those artifacts. The source manifest on `main` and `dev` retains the development ID.

### Debug reports
Use **Download debug report** in the addon popup to save a ZIP containing the active page URL, a page HTML snapshot, and up to 500 addon diagnostic and console messages in `addon-logs.yaml`. The report is created locally without access to your download history; your browser's download settings determine where it is saved. Attach the ZIP to an issue if you choose to share it. Diagnostic messages are captured even when the hidden debug option is off. Form control values are removed from the HTML, but the page content and logs can still contain private information; review it before sharing. Only logs captured after the addon starts are included, not existing DevTools console history.

## Credits
- [Austencm](https://github.com/austencm/youtube-auto-like)
- [DeadSix27](https://github.com/DeadSix27) ~ DE translation
- [JKetelaar](https://github.com/JKetelaar) ~ NL translation
- [Szmyk](https://github.com/Szmyk) ~ PL translation
- [Hultan](https://github.com/Hultan) ~ SV translation
- [C4H7Cl2O4P](https://github.com/C4H7Cl2O4P) ~ UK translation
- [Alexandre Pennetier](https://github.com/alexandre-pennetier) ~ FR translation
- [msmafra](https://github.com/msmafra) ~ PT translation
- [Plunts](https://github.com/Plunts) ~ DE translation + bug fix
- [GitMoleo](https://github.com/GitMoleo) ~ DE translation
- [Babico](https://github.com/babico) ~ TR translation
