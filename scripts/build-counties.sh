#!/usr/bin/env bash
# Build the two county files from Census 2025 data.
#   counties-calc.json     TIGER, includes water: used for point-in-county
#   counties-display.json  cartographic, clipped to the shoreline: used for drawing
set -euo pipefail
cd "$(dirname "$0")/.."
SRC=.cache/census OUT=public/data
get() { [ -s "$1" ] || { mkdir -p "$(dirname "$1")"; curl -sSfL -o "$1" "$2"; }; }
get $SRC/county.zip https://www2.census.gov/geo/tiger/TIGER2025/COUNTY/tl_2025_us_county.zip
get $SRC/cb.zip https://www2.census.gov/geo/tiger/GENZ2025/shp/cb_2025_us_county_500k.zip
# 50 states + DC. Territories are out of scope.
KEEP='+STATEFP <= 56'
FIELDS='id=GEOID,name=NAMELSAD,st=STATEFP'
npx mapshaper-xl 4gb $SRC/county.zip -filter "$KEEP" -simplify dp interval=${CALC_M:-10} keep-shapes -clean \
  -rename-layers counties -rename-fields "$FIELDS" -filter-fields id,name,st \
  -o $OUT/counties-calc.json format=topojson quantization=1000000 id-field=id force
npx mapshaper-xl 4gb $SRC/cb.zip -filter "$KEEP" -simplify interval=500 keep-shapes -clean \
  -rename-layers counties -rename-fields "$FIELDS" -filter-fields id,name,st \
  -o $OUT/counties-display.json format=topojson quantization=100000 id-field=id force
