# US County Collection

See every US county you have been to, from your Google Timeline.

The site reads your Timeline file in the browser. The file is never uploaded:
there is no server, and the page's security policy only lets it connect to its
own site. The browser saves your county list, first-visit dates, day counts, the mile
ranges you traveled on each Interstate and yearly totals, but no coordinates.

## Use it

1. Export Timeline from your phone.
   - Android: Settings, Location, Location services, Timeline, Export Timeline data.
   - iPhone: Google Maps, profile picture, Settings, Personal content, Export Timeline data.
2. Choose or drop the file on the page.

No Timeline? Select **Try a sample** to see a made-up year of trips.

| Format | Status |
|---|---|
| Android export | tested with a real file |
| iPhone export | written, not yet tested with a real file |
| Old Takeout `Records.json` | not supported |

## How counties are counted

A county counts if at least one location point falls inside it. Points recorded
during flights, and single points that jump away faster than a car can drive,
are ignored. Airports where you change planes count.

Select **Days** on the map to color counties by how many different days you were
there. Several trips through a county on one day count as one day. Dates use
approximate local time, so a point close to midnight can land on the next or
previous day. Days without any location point in your Timeline are not counted.

**Download image** makes a square PNG with the map and your totals, in the colors
the map shows at that moment. It is drawn in your browser. Days colors can show
which county you live in; Visited colors only show where you have been.

There are 3,144 counties and county equivalents in the 50 states and DC.
Connecticut uses the 9 planning regions that the Census Bureau uses today.

**By year** lists the counties you visited for the first time in each year, with
the number of counties and Interstate miles for that year.

## How Interstate miles are measured (experimental)

Select **Interstates** on the map. Points within 150 meters of an Interstate are
linked along the road if the distance and speed fit freeway travel. Each mile
counts once, however often you travel it, and a stretch with two numbers counts
once in the total. Any road vehicle counts, not only your own car.

On three real road trips (1,212 miles on I-40) the result was 11% too low,
mostly at the start and end of a trip. Repeated trips fill in the gaps.

Only one- and two-digit routes are included, not loops and spurs such as I-495.
Names follow the 2025 Census road file, which lacks some newer sections.

## Develop

Needs Node 24.

```
npm install
npm run dev
npm test
npm run build
npm run build:counties   # rebuild the boundary files from Census data
npm run build:interstates  # rebuild the Interstate centerlines from Census data
npm run build:sample     # rebuild the made-up sample file
```

Do not attach a real Timeline file to an issue: it contains your home address.

## Credits

Boundaries: US Census Bureau TIGER/Line and cartographic boundary files, 2025.
Interstates: US Census Bureau TIGER/Line primary roads, 2025.
Map drawing: [MapLibre GL JS](https://github.com/maplibre/maplibre-gl-js) and
[d3-geo](https://github.com/d3/d3-geo).
Code: MIT license.
