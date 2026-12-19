# MMM-VolcanoWatch

A [MagicMirror²](https://magicmirror.builders/) module by TouaregWarrior showing selected volcanic activity around the world from NOAA Aviation Weather Center and the [Smithsonian / USGS Weekly Volcanic Activity Report](https://volcano.si.edu/reports_weekly.cfm).

## Example

![Screenshot](MMM-VolcanoWatch.png)

## Features

- Rotate through worldwide reports, newest first. For matching volcano names and countries the newest entry wins. Different spellings may produce separate entries.
- Apply the age limit to each entry before calculating the rotation counter.
- Show the reporting source, a short description and a local alert where available. A dash means no unambiguous local alert was available for that entry.

### Sources and limitations

The [Smithsonian / USGS weekly feed](https://volcano.si.edu/news/WeeklyVolcanoRSS.xml) covers selected activity. If RSS fails, is at least seven days old or falls behind the saved edition, the module checks the weekly website. For website reports the period end at midnight UTC is used for age. Local alerts are extracted from prose and can be incomplete.

The [NOAA Aviation Weather Center](https://aviationweather.gov/api/data/isigmet?format=json) supplies international volcanic ash SIGMETs. The module uses the UTC receipt time and keeps the most recent notice per named volcano in memory for up to seven days between successful checks. Restarting clears this history. Unknown locations show the flight region where possible. Ash observations and forecasts may already have expired and do not establish current eruption status. Aviation notices never supply a ground alert.

[Tokyo VAAC](https://www.data.jma.go.jp/vaac/data/vaac_list.html) provides dated advisories and source elevations. The module checks up to eight distinct recent volcanoes from its index, looking back up to 31 days. A Tokyo bulletin within one hour before a newer NOAA notice can supply eruption context, satellite and missing movement details. The footer date belongs to the primary report. Elevation beside the country is source elevation above sea level, separate from the approximate ash height in the summary.

[MAGMA Indonesia](https://magma.esdm.go.id/v1/gunung-api/tingkat-aktivitas), [GeoNet](https://api.geonet.org.nz/volcano/val) and [VMGD](https://www.vmgd.gov.vu/geohazards/volcanoes) supply local alert snapshots for matching volcanoes. These listings may lack individual update timestamps. They never create new eruption entries or reset an existing report’s age. Matches use country, normalised names and selected aliases. The dashboards can change format.

Sources are checked independently. A failed source can leave saved reports visible with a warning. Use official local and aviation guidance for safety decisions.

## Requirements

MagicMirror² with its Node helper, Node.js 20+ compatible with your mirror and HTTPS internet access. No API key or extra npm packages.

## Installation

Extract the ZIP into `~/MagicMirror/modules/` so the main script is `~/MagicMirror/modules/MMM-VolcanoWatch/MMM-VolcanoWatch.js`.

To install from GitHub, run

```sh
cd ~/MagicMirror/modules
git clone https://github.com/TouaregWarrior/MMM-VolcanoWatch.git
```

Add the configuration below and restart MagicMirror².

## Updating

For ZIP installations replace the module folder with the new copy. For Git installations run

```sh
cd ~/MagicMirror/modules/MMM-VolcanoWatch
git pull
```

Restart MagicMirror². If your PM2 process is named MagicMirror, run `pm2 restart MagicMirror`.

## Configuration

Add the object to your existing modules array in `config/config.js`.

```js
{ 
  module: "MMM-VolcanoWatch", 
  position: "top_right" 
},
]
```

Full example using the defaults

```js
{
  module: "MMM-VolcanoWatch",
  position: "top_right",
  header: "Volcano Watch",
  config: {
    width: "450px",
    updateInterval: 3600000,
    rotationInterval: 15000,
    showUpdateTime: true,
    showSummary: true,
    showElevation: true,
    useMetric: true,
    useColour: true,
    maxReportAgeDays: 14,
    showAgeWarning: true,
    hideExpiredReports: false
  }
},
```

To hide reports older than seven complete days, set `maxReportAgeDays` to `7` and `hideExpiredReports` to `true`. Keep a comma between each option.

## Configuration Options

| Option | Default | Description |
| --- | --- | --- |
| position | Required | MagicMirror region outside config |
| header | Volcano Watch | Title outside config |
| width | "450px" | CSS width limited by region |
| updateInterval | 3600000 | Feed check in milliseconds, minimum 900000 |
| rotationInterval | 15000 | Time per volcano in milliseconds, minimum 5000 |
| showUpdateTime | true | Show successful fetch time in local HH:mm:ss |
| showSummary | true | Show report extract or aviation summary |
| showElevation | true | Show source elevation beside the country when available |
| useMetric | true | Use metres and km/h for structured aviation data. False selects feet and knots. Original narrative extracts keep their units. |
| useColour | true | Highlight activity, recognised local alerts and warnings |
| maxReportAgeDays | 14 | Maximum age in complete 24-hour periods since publication, period end or notice receipt. Accepts non-negative integers. |
| showAgeWarning | true | Show the actual age once it exceeds the limit. Refresh errors remain visible independently. |
| hideExpiredReports | false | Hide expired entries. Show “No recent reports” if none remain. |

### Local alert colours

Colours are visual cues chosen for this module. They do not represent aviation codes or a universal hazard scale. The reported local value stays visible. Named colours are shown directly. US Normal, Advisory, Watch and Warning use green, yellow, orange and red. Numeric values use the scale stated beside the alert in the report.

| Reported scale | Colours from lowest to highest |
| --- | --- |
| 0–5 | Green, lime, yellow, orange, red, crimson |
| 1–4 | Green, yellow, orange, red |
| Japan, five levels (1–5) | Green, yellow, orange, red, crimson |

Unrecognised scales stay white. Set `useColour: false` for monochrome.

## Notifications

No public notifications. VW_FETCH, VW_DATA and VW_ERROR are internal socket messages.

## Development

Run `npm test` to check parsing, duplicate handling, regional alert matching and recovery from source failures using offline examples. Run `node --check node_helper.js` to check helper syntax.

## Support

If you find this module useful, please consider buying me a coffee to support its continued development.

All my MagicMirror modules are developed and maintained in my spare time.

[![Buy Me a Coffee](https://cdn.buymeacoffee.com/buttons/v2/default-yellow.png)](https://buymeacoffee.com/touaregwarrior)

## License

[MIT](LICENSE.md). Based on Dennis Rosenbaum’s MMM-Template. Report content belongs to its respective providers.

## Changelog

See [CHANGELOG.md](CHANGELOG.md).
