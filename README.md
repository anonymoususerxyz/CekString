# CekString

Check an Android translation before you send a pull request. CekString compares the **default XML** with **one translation**, flags structural differences and points to the relevant line. It works in a browser without a server or on the command line. The interface and explanations are in Indonesian.

[Download the offline app](https://github.com/anonymoususerxyz/CekString/releases/latest/download/CekString.html) · [Report a problem](https://github.com/anonymoususerxyz/CekString/issues) · [Contribute](CONTRIBUTING.md)

## Coba di HP atau laptop

1. Unduh **CekString.html** dari [rilis terbaru](https://github.com/anonymoususerxyz/CekString/releases/latest). Buka berkas di browser yang menjalankan JavaScript. Jika pratinjau berkas tidak interaktif, pilih **Buka dengan** lalu pilih browser.
2. Contoh bawaan berisi tiga temuan. Ketuk salah satunya untuk melihat baris terkait. Tekan **Contoh perbaikan** untuk membandingkan dengan versi yang sudah benar.
3. Tekan **Kosongkan**. Gunakan **Buka XML** pada kedua kotak atau tempel isi berkas. Letakkan versi bawaan aplikasi di **Sumber** dan versi bahasa tujuan di **Terjemahan**.
4. Tekan **Periksa terjemahan**. Saring hasil, cari nama kunci, atau pilih **Unduh JSON** untuk menyimpan seluruh laporan.

Semua pemeriksaan berjalan di perangkatmu. Simpan perubahan dengan menyalin teks ke berkas asli sebelum menutup halaman. Angka persentase menunjukkan berapa banyak kunci yang tersedia, termasuk kunci yang masih memiliki masalah.

### Contoh

```xml
<!-- Sumber -->
<string name="battery">Battery: %1$d%%</string>
<!-- Terjemahan yang perlu diperbaiki -->
<string name="battery">Baterai: %1$s%%</string>
<!-- Terjemahan setelah diperbaiki -->
<string name="battery">Baterai: %1$d%%</string>
```

Jika aplikasi mengirim bilangan bulat untuk argumen pertama, pertahankan penanda `%1$d`. Tanda `%%` mencetak satu karakter persen.

## Command line

Run these commands in a checkout with Node.js 20 or newer and npm installed.

```sh
npm ci --ignore-scripts
node cli.js --demo
```

The demo intentionally returns exit code **1** with two errors and one warning. Compare your own Android files from the project root.

```sh
node cli.js app/src/main/res/values/strings.xml app/src/main/res/values-in/strings.xml
node cli.js --strict --json source.xml translation.xml > report.json
```

| Exit code | Meaning |
| --- | --- |
| 0 | No errors. By default warnings are allowed. |
| 1 | Error found, or any warning when using `--strict`. |
| 2 | Invalid arguments, unreadable file or unsupported XML input. |

The JSON report uses `stats` and `issues`. An input failure returns `error` with a side, line and message. Lines start at 1. A missing key points to the source. Reports can reveal resource names and format tokens. Check them before sharing.

## Checks and limits

| Severity | Code | Meaning |
| --- | --- | --- |
| Error | `format` | The argument number, type or number of occurrences changed. Explicit positions can move. |
| Error | `empty` | The original has text and the translation is blank. |
| Error | `duplicate` | A resource or plural quantity occurs twice in the same file. |
| Error | `count` | A string array has a different number of items. Array indexes start at 0. |
| Error | `other` | A plural resource lacks the fallback quantity. |
| Warning | `missing` / `extra` | A key is present on only one side. Android may fall back to a default or load a key from another file. |
| Warning | `locked` | A translation exists for a source marked `translatable="false"`. |

- Compare a matching pair of UTF-8 `<resources>` files up to 2 MiB each. Supported entries are `string`, `item type="string"`, `string-array` and `plurals`. Other resources are ignored. DTDs are rejected.
- Plural categories may differ across languages. New quantities are compared to the source's `other` form. Review intentional differences manually.
- Format checking covers common Java Formatter tokens, explicit and relative indexes, date/time tokens, escaped percentages and newlines. Source `formatted="false"` disables this check. Unusual flags, malformed tokens, literal percent signs, aliases and ICU patterns can need manual review.
- This is a text-level check. It cannot judge translation quality, visual fit, or Android resource merging. Keep using Android Lint and building the application.

## Develop

```sh
npm test
npm run build
npm run test:web
```

The build produces **dist/CekString.html**, a self-contained file. The browser tests require an existing Google Chrome installation. Set `CHROME_PATH` to use another Chromium executable. The browser and CLI share [one checker](cekstring.js). See [the contribution guide](CONTRIBUTING.md) for the release checklist.

### References

[Android string resources](https://developer.android.com/guide/topics/resources/string-resource) · [Android localization](https://developer.android.com/guide/topics/resources/localization) · [Java Formatter](https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/Formatter.html).

## License

CekString is available under the [MIT license](LICENSE). The offline build includes [sax-js](https://github.com/isaacs/sax-js), under the [Blue Oak Model License 1.0.0](https://blueoakcouncil.org/license/1.0.0). Both notices are embedded in the generated HTML.
