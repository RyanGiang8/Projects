let node_fs_promises = require("node:fs/promises");
let node_path = require("node:path");
// src/engine/weather.ts
const VARS = [
	"temperature_2m",
	"apparent_temperature",
	"wet_bulb_temperature_2m",
	"precipitation",
	"freezing_level_height",
	"wind_speed_10m",
	"wind_gusts_10m",
	"visibility",
	"weather_code"
];
/**
* Two requests. The main one uses Environment Canada's model: against 16 hills' own 7-day snow reports on 2026-12-27 the service's
* default (a US model in the West) was typically off by about 4 times, this one with the density below by about 1.6 times.
* Checked again on 2026-12-28 against measured precipitation at 78 US government mountain stations: typically off 1.1 to 1.7 times in the Northwest,
* Rockies and Utah, better than the US and European models. In California and Nevada the US model won clearly (1.2 against 2.0), so those use it.
* Visibility and freezing level come from the default, because the Canadian model has neither.
*/
const EXTRA = ["freezing_level_height", "visibility"];
const US_MODEL = /* @__PURE__ */ new Set([
	"CA",
	"NV",
	"AK"
]);
const modelOf = (r) => US_MODEL.has(r.prov) ? "gfs_seamless" : "gem_seamless";
/** One model per request: never mix hills from both sides of modelOf. */
function buildUrl(resorts, extra = false) {
	const pts = resorts.flatMap((r) => [[
		r.lat,
		r.lon,
		r.top
	], [
		r.baseLat,
		r.baseLon,
		r.base
	]]);
	const col = (i) => pts.map((p) => p[i]).join(",");
	const vars = extra ? EXTRA : VARS.filter((v) => !EXTRA.includes(v));
	return `https://api.open-meteo.com/v1/forecast?latitude=${col(0)}&longitude=${col(1)}&elevation=${col(2)}&hourly=${vars.join(",")}&past_days=7&forecast_days=7&timezone=auto${extra ? "" : `&models=${modelOf(resorts[0])}`}`;
}
/** Adds visibility and freezing level by hour. Without them the forecast still works; both read as unknown. */
function mergeExtra(main, extra) {
	if (!Array.isArray(extra) || extra.length !== main.length) return main;
	return main.map((m, k) => {
		const x = extra[k]?.hourly;
		if (!x?.time?.length) return m;
		const at = new Map(x.time.map((t, i) => [t, i])), pick = (v) => m.hourly.time.map((t) => x[v]?.[at.get(t) ?? -1] ?? null);
		return {
			...m,
			hourly: {
				...m.hourly,
				freezing_level_height: pick("freezing_level_height"),
				visibility: pick("visibility")
			}
		};
	});
}
/** Changes with a hill's position or heights, or with the weather model, so an outdated copy is never used. */
const pointKey = (r) => [
	modelOf(r),
	r.lat,
	r.lon,
	r.top,
	r.base
].join();
// public/data/resorts.json
var resorts_default = [
	{
		"id": "ashland",
		"name": "Mount Ashland",
		"prov": "OR",
		"town": null,
		"region": "cascades",
		"lat": 42.08436,
		"lon": -122.71228,
		"baseLat": 42.08287,
		"baseLon": -122.70399,
		"top": 2278,
		"base": 1926,
		"runs": 57,
		"levels": {
			"easy": 4,
			"intermediate": 23,
			"advanced": 14,
			"expert": 5,
			"unrated": 11
		},
		"mix": {
			"easy": .03,
			"intermediate": .47,
			"advanced": .31,
			"expert": .05,
			"unrated": .15
		},
		"lifts": {
			"chair": 5,
			"carpet": 1
		},
		"longestRun": 969,
		"litRuns": 5,
		"site": "https://www.mtashland.com/",
		"statusFeed": "none",
		"season": {
			"open": "12-01",
			"close": "04-15",
			"shut": "2026-12-28"
		},
		"price": {
			"currency": "USD",
			"adult": 86,
			"season": "2026-27",
			"sources": ["https://www.mtashland.com/lift-tickets/"],
			"checked": "2026-12-28",
			"weekday": 55,
			"child": 76
		},
		"passes": [],
		"part": 0,
		"cams": "https://www.mtashland.com/webcams/"
	},
	{
		"id": "willamettepass",
		"name": "Willamette Pass",
		"prov": "OR",
		"town": null,
		"region": "cascades",
		"lat": 43.60743,
		"lon": -122.02284,
		"baseLat": 43.59956,
		"baseLon": -122.03463,
		"top": 2035,
		"base": 1561,
		"runs": 34,
		"levels": {
			"easy": 5,
			"intermediate": 14,
			"advanced": 12,
			"expert": 3
		},
		"mix": {
			"easy": .16,
			"intermediate": .54,
			"advanced": .28,
			"expert": .03
		},
		"lifts": {
			"chair": 5,
			"carpet": 1
		},
		"longestRun": 1978,
		"litRuns": 6,
		"site": "https://www.willamettepass.ski/",
		"statusFeed": "none",
		"season": {
			"open": "12-01",
			"close": "04-15"
		},
		"price": {
			"currency": "USD",
			"season": "unknown",
			"sources": [],
			"checked": "2026-12-28"
		},
		"passes": [],
		"part": 0,
		"cams": "https://www.willamettepass.ski/weather-conditions-webcams/webcams/"
	},
	{
		"id": "warnercanyon",
		"name": "Warner Canyon",
		"prov": "OR",
		"town": null,
		"region": "cascades",
		"lat": 42.23337,
		"lon": -120.29729,
		"baseLat": 42.23692,
		"baseLon": -120.29583,
		"top": 1974,
		"base": 1744,
		"runs": 21,
		"levels": {
			"easy": 4,
			"intermediate": 4,
			"advanced": 13
		},
		"mix": {
			"easy": .29,
			"intermediate": .14,
			"advanced": .57
		},
		"lifts": { "chair": 1 },
		"longestRun": 1351,
		"litRuns": 0,
		"site": "https://www.warner-canyon.com/",
		"statusFeed": "none",
		"season": {
			"open": "12-01",
			"close": "04-15",
			"shut": "2026-12-28"
		},
		"price": {
			"currency": "USD",
			"season": "unknown",
			"sources": [],
			"checked": "2026-12-28"
		},
		"passes": [],
		"part": 0
	},
	{
		"id": "soldier",
		"name": "Soldier Mountain",
		"prov": "ID",
		"town": null,
		"region": "northrockies",
		"lat": 43.48935,
		"lon": -114.84106,
		"baseLat": 43.484,
		"baseLon": -114.82864,
		"top": 2187,
		"base": 1767,
		"runs": 37,
		"levels": {
			"easy": 10,
			"intermediate": 12,
			"advanced": 15
		},
		"mix": {
			"easy": .38,
			"intermediate": .3,
			"advanced": .33
		},
		"lifts": {
			"chair": 2,
			"carpet": 1
		},
		"longestRun": 2594,
		"litRuns": 0,
		"site": "https://soldiermountain.com",
		"statusFeed": "none",
		"season": {
			"open": "12-26",
			"close": "04-08",
			"set": true
		},
		"price": {
			"currency": "USD",
			"season": "unknown",
			"sources": [],
			"checked": "2026-12-28"
		},
		"passes": ["Indy"],
		"part": 0
	},
	{
		"id": "magic",
		"name": "Magic",
		"prov": "ID",
		"town": null,
		"region": "northrockies",
		"lat": 42.18647,
		"lon": -114.28496,
		"baseLat": 42.18905,
		"baseLon": -114.28466,
		"top": 2243,
		"base": 2063,
		"runs": 26,
		"levels": {
			"easy": 6,
			"intermediate": 10,
			"advanced": 9,
			"expert": 1
		},
		"mix": {
			"easy": .35,
			"intermediate": .31,
			"advanced": .31,
			"expert": .04
		},
		"lifts": {
			"chair": 1,
			"carpet": 2
		},
		"longestRun": 1165,
		"litRuns": 0,
		"site": "https://magicmountainresort.com/",
		"statusFeed": "none",
		"season": {
			"open": "12-05",
			"close": "04-08",
			"days": [
				0,
				4,
				5,
				6
			]
		},
		"price": {
			"currency": "USD",
			"season": "unknown",
			"sources": [],
			"checked": "2026-12-28"
		},
		"passes": ["Indy"],
		"part": 0
	},
	{
		"id": "pomerelle",
		"name": "Pomerelle",
		"prov": "ID",
		"town": null,
		"region": "northrockies",
		"lat": 42.31383,
		"lon": -113.61368,
		"baseLat": 42.31807,
		"baseLon": -113.60835,
		"top": 2639,
		"base": 2352,
		"runs": 33,
		"levels": {
			"easy": 9,
			"intermediate": 15,
			"advanced": 9
		},
		"mix": {
			"easy": .24,
			"intermediate": .52,
			"advanced": .24
		},
		"lifts": {
			"chair": 2,
			"carpet": 1
		},
		"longestRun": 1146,
		"litRuns": 0,
		"site": "https://www.pomerelle.com/",
		"statusFeed": "none",
		"season": {
			"open": "12-05",
			"close": "04-08"
		},
		"price": {
			"currency": "USD",
			"season": "unknown",
			"sources": [],
			"checked": "2026-12-28"
		},
		"passes": ["Indy"],
		"part": 0
	},
	{
		"id": "brianhead",
		"name": "Brian Head",
		"prov": "UT",
		"town": "Brian Head",
		"region": "rockies",
		"lat": 37.69113,
		"lon": -112.84699,
		"baseLat": 37.70217,
		"baseLon": -112.84885,
		"top": 3325,
		"base": 2929,
		"runs": 62,
		"levels": {
			"easy": 15,
			"intermediate": 26,
			"advanced": 21
		},
		"mix": {
			"easy": .32,
			"intermediate": .39,
			"advanced": .29
		},
		"lifts": {
			"chair": 8,
			"surface": 2,
			"carpet": 3
		},
		"longestRun": 1427,
		"litRuns": 1,
		"site": "https://www.brianhead.com",
		"statusFeed": "none",
		"season": {
			"open": "11-27",
			"close": "04-10"
		},
		"price": {
			"currency": "USD",
			"season": "unknown",
			"sources": [],
			"checked": "2026-12-28"
		},
		"passes": [],
		"part": 0,
		"cams": "https://www.brianhead.com/weather-conditions-webcams/webcams/"
	},
	{
		"id": "pebblecreek",
		"name": "Pebble Creek",
		"prov": "ID",
		"town": null,
		"region": "northrockies",
		"lat": 42.77213,
		"lon": -112.15276,
		"baseLat": 42.78158,
		"baseLon": -112.16344,
		"top": 2594,
		"base": 1945,
		"runs": 53,
		"levels": {
			"easy": 9,
			"intermediate": 15,
			"advanced": 26,
			"expert": 3
		},
		"mix": {
			"easy": .28,
			"intermediate": .31,
			"advanced": .37,
			"expert": .04
		},
		"lifts": { "chair": 3 },
		"longestRun": 3543,
		"litRuns": 0,
		"site": "https://www.pebblecreekskiarea.com/",
		"statusFeed": "none",
		"season": {
			"open": "12-26",
			"close": "04-08",
			"set": true
		},
		"price": {
			"currency": "USD",
			"adult": 83,
			"season": "2026-27",
			"sources": ["https://pebblecreekskiarea.com/tickets-passes/"],
			"checked": "2026-12-28",
			"child": 58
		},
		"passes": ["Indy"],
		"part": 0,
		"cams": "https://pebblecreekskiarea.com/the-mountain/webcam/"
	},
	{
		"id": "nordicvalleywolf",
		"name": "Nordic Valley",
		"prov": "UT",
		"town": null,
		"region": "rockies",
		"lat": 41.30245,
		"lon": -111.86723,
		"baseLat": 41.3112,
		"baseLon": -111.8642,
		"top": 2150,
		"base": 1631,
		"runs": 40,
		"levels": {
			"easy": 9,
			"intermediate": 13,
			"advanced": 14,
			"expert": 3,
			"unrated": 1
		},
		"mix": {
			"easy": .38,
			"intermediate": .3,
			"advanced": .23,
			"expert": .06,
			"unrated": .02
		},
		"lifts": {
			"chair": 4,
			"surface": 1,
			"carpet": 1
		},
		"longestRun": 2529,
		"litRuns": 0,
		"site": "https://www.nordicvalley.ski/",
		"statusFeed": "none",
		"season": {
			"open": "11-27",
			"close": "04-10"
		},
		"price": {
			"currency": "USD",
			"season": "unknown",
			"sources": [],
			"checked": "2026-12-28"
		},
		"passes": [],
		"part": 0,
		"cams": "https://www.nordicvalley.ski/nordic-valley-weather-conditions-webcams/"
	},
	{
		"id": "snowbasin",
		"name": "Snowbasin",
		"prov": "UT",
		"town": null,
		"region": "rockies",
		"lat": 41.20123,
		"lon": -111.86262,
		"baseLat": 41.21548,
		"baseLon": -111.85841,
		"top": 2828,
		"base": 1951,
		"runs": 127,
		"levels": {
			"easy": 9,
			"intermediate": 46,
			"advanced": 63,
			"expert": 8,
			"unrated": 1
		},
		"mix": {
			"easy": .09,
			"intermediate": .49,
			"advanced": .39,
			"expert": .04
		},
		"lifts": {
			"chair": 7,
			"gondola": 3,
			"surface": 1,
			"carpet": 1
		},
		"longestRun": 3135,
		"litRuns": 0,
		"site": "https://www.snowbasin.com/",
		"statusFeed": "none",
		"season": {
			"open": "11-27",
			"close": "04-10"
		},
		"price": {
			"currency": "USD",
			"season": "unknown",
			"sources": [],
			"checked": "2026-12-28"
		},
		"passes": ["Ikon", "Mountain Collective"],
		"part": 0,
		"cams": "https://www.snowbasin.com/the-mountain/web-cams/"
	},
	{
		"id": "powder",
		"name": "Powder Mountain",
		"prov": "UT",
		"town": null,
		"region": "rockies",
		"lat": 41.38392,
		"lon": -111.76363,
		"baseLat": 41.41306,
		"baseLon": -111.74108,
		"top": 2745,
		"base": 2022,
		"runs": 209,
		"levels": {
			"easy": 30,
			"intermediate": 50,
			"advanced": 121,
			"expert": 8
		},
		"mix": {
			"easy": .28,
			"intermediate": .25,
			"advanced": .44,
			"expert": .03
		},
		"lifts": {
			"chair": 11,
			"surface": 3
		},
		"longestRun": 5027,
		"litRuns": 0,
		"site": "https://powdermountain.com/",
		"statusFeed": "none",
		"season": {
			"open": "11-27",
			"close": "04-10"
		},
		"price": {
			"currency": "USD",
			"season": "unknown",
			"sources": [],
			"checked": "2026-12-28"
		},
		"passes": [],
		"part": 0,
		"cams": "https://powdermountain.com/conditions#webcams"
	},
	{
		"id": "cherrypeak",
		"name": "Cherry Peak",
		"prov": "UT",
		"town": null,
		"region": "rockies",
		"lat": 41.92229,
		"lon": -111.75335,
		"baseLat": 41.92606,
		"baseLon": -111.75714,
		"top": 2131,
		"base": 1764,
		"runs": 32,
		"levels": {
			"easy": 11,
			"intermediate": 10,
			"advanced": 10,
			"expert": 1
		},
		"mix": {
			"easy": .4,
			"intermediate": .29,
			"advanced": .29,
			"expert": .02
		},
		"lifts": {
			"chair": 3,
			"carpet": 1
		},
		"longestRun": 1433,
		"litRuns": 0,
		"site": "https://www.skicpr.com/",
		"statusFeed": "none",
		"season": {
			"open": "11-27",
			"close": "04-10"
		},
		"price": {
			"currency": "USD",
			"adult": 55,
			"season": "unknown",
			"sources": ["https://www.skicpr.com/day-passes"],
			"checked": "2026-12-28",
			"child": 42
		},
		"passes": ["Indy"],
		"part": 1
	},
	{
		"id": "arizonasnowbowl",
		"name": "Arizona Snowbowl",
		"prov": "AZ",
		"town": null,
		"region": "rockies",
		"lat": 35.33008,
		"lon": -111.69806,
		"baseLat": 35.33221,
		"baseLon": -111.71257,
		"top": 3508,
		"base": 2791,
		"runs": 49,
		"levels": {
			"easy": 13,
			"intermediate": 23,
			"advanced": 13
		},
		"mix": {
			"easy": .22,
			"intermediate": .53,
			"advanced": .25
		},
		"lifts": {
			"chair": 5,
			"gondola": 1,
			"carpet": 2
		},
		"longestRun": 930,
		"litRuns": 0,
		"site": "https://www.snowbowl.ski/",
		"statusFeed": "none",
		"season": {
			"open": "11-20",
			"close": "04-10"
		},
		"price": {
			"currency": "USD",
			"season": "unknown",
			"sources": [],
			"checked": "2026-12-28"
		},
		"passes": [],
		"part": 1,
		"cams": "https://www.snowbowl.ski/the-mountain/weather-conditions-webcams/webcams/"
	},
	{
		"id": "snowbird",
		"name": "Snowbird",
		"prov": "UT",
		"town": "Alta",
		"region": "rockies",
		"lat": 40.56717,
		"lon": -111.65231,
		"baseLat": 40.5775,
		"baseLon": -111.66823,
		"top": 3340,
		"base": 2365,
		"runs": 193,
		"levels": {
			"easy": 17,
			"intermediate": 46,
			"advanced": 76,
			"expert": 54
		},
		"mix": {
			"easy": .1,
			"intermediate": .29,
			"advanced": .39,
			"expert": .22,
			"unrated": .01
		},
		"lifts": {
			"chair": 10,
			"gondola": 1,
			"carpet": 3
		},
		"longestRun": 2541,
		"litRuns": 1,
		"site": "https://www.snowbird.com/",
		"statusFeed": "none",
		"season": {
			"open": "11-27",
			"close": "04-10"
		},
		"price": {
			"currency": "USD",
			"season": "unknown",
			"sources": [],
			"checked": "2026-12-28"
		},
		"passes": ["Ikon", "Mountain Collective"],
		"part": 1
	},
	{
		"id": "alta",
		"name": "Alta",
		"prov": "UT",
		"town": "Alta",
		"region": "rockies",
		"lat": 40.57899,
		"lon": -111.62448,
		"baseLat": 40.58993,
		"baseLon": -111.63149,
		"top": 3216,
		"base": 2602,
		"runs": 123,
		"levels": {
			"easy": 7,
			"intermediate": 29,
			"advanced": 61,
			"expert": 26
		},
		"mix": {
			"easy": .14,
			"intermediate": .28,
			"advanced": .4,
			"expert": .14,
			"unrated": .04
		},
		"lifts": {
			"chair": 7,
			"surface": 2,
			"carpet": 2
		},
		"longestRun": 3921,
		"litRuns": 0,
		"site": "https://www.alta.com/",
		"statusFeed": "none",
		"season": {
			"open": "11-27",
			"close": "04-10"
		},
		"price": {
			"currency": "USD",
			"adult": 224,
			"season": "2026-27",
			"sources": ["https://www.alta.com/tickets-and-passes"],
			"checked": "2026-12-28",
			"weekday": 203,
			"child": 125
		},
		"passes": ["Ikon", "Mountain Collective"],
		"part": 1
	},
	{
		"id": "kellycanyon",
		"name": "Kelly Canyon",
		"prov": "ID",
		"town": null,
		"region": "northrockies",
		"lat": 43.63913,
		"lon": -111.62056,
		"baseLat": 43.64565,
		"baseLon": -111.63053,
		"top": 2036,
		"base": 1770,
		"runs": 50,
		"levels": {
			"easy": 11,
			"intermediate": 22,
			"advanced": 14,
			"expert": 3
		},
		"mix": {
			"easy": .43,
			"intermediate": .39,
			"advanced": .17
		},
		"lifts": {
			"chair": 5,
			"surface": 1
		},
		"longestRun": 2915,
		"litRuns": 33,
		"site": "https://kellycanyonresort.com/",
		"statusFeed": "none",
		"season": {
			"open": "12-05",
			"close": "04-08"
		},
		"price": {
			"currency": "USD",
			"season": "unknown",
			"sources": [],
			"checked": "2026-12-28"
		},
		"passes": ["Indy"],
		"part": 1
	},
	{
		"id": "solitude",
		"name": "Solitude",
		"prov": "UT",
		"town": "Alta",
		"region": "rockies",
		"lat": 40.61233,
		"lon": -111.60379,
		"baseLat": 40.62356,
		"baseLon": -111.59828,
		"top": 3051,
		"base": 2439,
		"runs": 86,
		"levels": {
			"easy": 5,
			"intermediate": 41,
			"advanced": 26,
			"expert": 14
		},
		"mix": {
			"easy": .06,
			"intermediate": .55,
			"advanced": .26,
			"expert": .14
		},
		"lifts": {
			"chair": 8,
			"carpet": 1
		},
		"longestRun": 2735,
		"litRuns": 0,
		"site": "https://solitudemountain.com/",
		"statusFeed": "runs",
		"season": {
			"open": "11-27",
			"close": "04-10"
		},
		"price": {
			"currency": "USD",
			"season": "unknown",
			"sources": [],
			"checked": "2026-12-28"
		},
		"passes": ["Ikon"],
		"part": 1,
		"cams": "https://www.solitudemountain.com/mountain-and-village/webcams"
	},
	{
		"id": "sundance",
		"name": "Sundance",
		"prov": "UT",
		"town": null,
		"region": "rockies",
		"lat": 40.37984,
		"lon": -111.58838,
		"baseLat": 40.39157,
		"baseLon": -111.57909,
		"top": 2512,
		"base": 1859,
		"runs": 70,
		"levels": {
			"easy": 15,
			"intermediate": 22,
			"advanced": 29,
			"expert": 4
		},
		"mix": {
			"easy": .23,
			"intermediate": .45,
			"advanced": .29,
			"expert": .03
		},
		"lifts": {
			"chair": 7,
			"carpet": 3
		},
		"longestRun": 2150,
		"litRuns": 20,
		"site": "https://www.sundanceresort.com/",
		"statusFeed": "none",
		"season": {
			"open": "11-27",
			"close": "04-10"
		},
		"price": {
			"currency": "USD",
			"adult": 169,
			"season": "2026-27",
			"sources": ["https://www.sundanceresort.com/tickets-passes/"],
			"checked": "2026-12-28",
			"child": 99
		},
		"passes": [],
		"part": 1,
		"cams": "https://www.sundanceresort.com/webcams/"
	},
	{
		"id": "woodward",
		"name": "Woodward Park City",
		"prov": "UT",
		"town": "Summit Park",
		"region": "rockies",
		"lat": 40.75138,
		"lon": -111.58351,
		"baseLat": 40.75366,
		"baseLon": -111.5862,
		"top": 2073,
		"base": 1967,
		"runs": 7,
		"levels": {
			"easy": 5,
			"intermediate": 2
		},
		"mix": {
			"easy": .6,
			"intermediate": .4
		},
		"lifts": {
			"chair": 1,
			"carpet": 3
		},
		"longestRun": 1359,
		"litRuns": 9,
		"site": "https://www.woodwardparkcity.com/",
		"statusFeed": "none",
		"season": {
			"open": "11-27",
			"close": "04-10"
		},
		"price": {
			"currency": "USD",
			"adult": 55,
			"season": "unknown",
			"sources": ["https://www.woodwardparkcity.com/tickets/ski-ride/"],
			"checked": "2026-12-28"
		},
		"passes": [],
		"part": 1
	},
	{
		"id": "brighton",
		"name": "Brighton",
		"prov": "UT",
		"town": null,
		"region": "rockies",
		"lat": 40.59203,
		"lon": -111.58003,
		"baseLat": 40.59938,
		"baseLon": -111.58604,
		"top": 3184,
		"base": 2666,
		"runs": 64,
		"levels": {
			"easy": 12,
			"intermediate": 29,
			"advanced": 18,
			"expert": 5
		},
		"mix": {
			"easy": .24,
			"intermediate": .46,
			"advanced": .25,
			"expert": .06
		},
		"lifts": {
			"chair": 6,
			"carpet": 2
		},
		"longestRun": 2329,
		"litRuns": 39,
		"site": "https://brightonresort.com/",
		"statusFeed": "none",
		"season": {
			"open": "11-27",
			"close": "04-10"
		},
		"price": {
			"currency": "USD",
			"season": "unknown",
			"sources": [],
			"checked": "2026-12-28"
		},
		"passes": ["Ikon"],
		"part": 1
	},
	{
		"id": "beaver",
		"name": "Beaver Mountain",
		"prov": "UT",
		"town": null,
		"region": "rockies",
		"lat": 41.97314,
		"lon": -111.55242,
		"baseLat": 41.96793,
		"baseLon": -111.53848,
		"top": 2670,
		"base": 2180,
		"runs": 45,
		"levels": {
			"easy": 13,
			"intermediate": 13,
			"advanced": 19
		},
		"mix": {
			"easy": .33,
			"intermediate": .26,
			"advanced": .39,
			"expert": .01,
			"unrated": .01
		},
		"lifts": {
			"chair": 4,
			"carpet": 2
		},
		"longestRun": 1865,
		"litRuns": 0,
		"site": "https://www.skithebeav.com/",
		"statusFeed": "none",
		"season": {
			"open": "11-27",
			"close": "04-10"
		},
		"price": {
			"currency": "USD",
			"adult": 75,
			"season": "2026-27",
			"sources": ["https://www.skithebeav.com/tickets-and-passes/"],
			"checked": "2026-12-28",
			"child": 60
		},
		"passes": ["Indy"],
		"part": 1,
		"cams": "https://www.skithebeav.com/mountain/conditions/"
	},
	{
		"id": "parkcity",
		"name": "Park City",
		"prov": "UT",
		"town": "Park City",
		"region": "rockies",
		"lat": 40.65434,
		"lon": -111.54873,
		"baseLat": 40.65287,
		"baseLon": -111.51026,
		"top": 3042,
		"base": 2102,
		"runs": 344,
		"levels": {
			"easy": 27,
			"intermediate": 148,
			"advanced": 100,
			"expert": 68,
			"unrated": 1
		},
		"mix": {
			"easy": .09,
			"intermediate": .52,
			"advanced": .22,
			"expert": .16,
			"unrated": .01
		},
		"lifts": {
			"chair": 32,
			"gondola": 8,
			"surface": 1,
			"carpet": 3
		},
		"longestRun": 4384,
		"litRuns": 1,
		"site": "https://parkcitymountain.com/",
		"statusFeed": "none",
		"season": {
			"open": "11-27",
			"close": "04-10"
		},
		"price": {
			"currency": "USD",
			"season": "unknown",
			"sources": [],
			"checked": "2026-12-28"
		},
		"passes": ["Epic"],
		"part": 1
	},
	{
		"id": "deervalley",
		"name": "Deer Valley",
		"prov": "UT",
		"town": "Park City",
		"region": "rockies",
		"lat": 40.61501,
		"lon": -111.48317,
		"baseLat": 40.61989,
		"baseLon": -111.44306,
		"top": 2911,
		"base": 1964,
		"runs": 232,
		"levels": {
			"easy": 57,
			"intermediate": 97,
			"advanced": 67,
			"expert": 11
		},
		"mix": {
			"easy": .34,
			"intermediate": .43,
			"advanced": .21,
			"expert": .01,
			"unrated": .01
		},
		"lifts": {
			"chair": 30,
			"gondola": 6,
			"surface": 1
		},
		"longestRun": 6924,
		"litRuns": 0,
		"site": "https://www.deervalley.com/",
		"statusFeed": "runs",
		"season": {
			"open": "11-27",
			"close": "04-10"
		},
		"price": {
			"currency": "USD",
			"season": "unknown",
			"sources": [],
			"checked": "2026-12-28"
		},
		"passes": ["Ikon"],
		"part": 1,
		"cams": "https://www.deervalley.com/explore-the-mountain/webcams"
	},
	{
		"id": "hoodoo",
		"name": "Hoodoo",
		"prov": "OR",
		"town": null,
		"region": "cascades",
		"lat": 44.40418,
		"lon": -121.88061,
		"baseLat": 44.40921,
		"baseLon": -121.87227,
		"top": 1728,
		"base": 1427,
		"runs": 41,
		"levels": {
			"easy": 13,
			"intermediate": 14,
			"advanced": 13,
			"expert": 1
		},
		"mix": {
			"easy": .47,
			"intermediate": .27,
			"advanced": .24,
			"expert": .02
		},
		"lifts": {
			"chair": 5,
			"carpet": 1
		},
		"longestRun": 2708,
		"litRuns": 14,
		"site": "https://hoodoo.com/",
		"statusFeed": "none",
		"season": {
			"open": "12-23",
			"close": "04-15",
			"set": true
		},
		"price": {
			"currency": "USD",
			"adult": 89,
			"season": "2026-27",
			"sources": ["https://hoodoo.com/rates/lift-tickets/"],
			"checked": "2026-12-28",
			"weekday": 79,
			"child": 50
		},
		"passes": ["Indy"],
		"part": 2,
		"cams": "https://hoodoo.com/the-mountain/webcams/"
	},
	{
		"id": "hoodskibowl",
		"name": "Mt. Hood Skibowl",
		"prov": "OR",
		"town": "Government Camp",
		"region": "cascades",
		"lat": 45.29435,
		"lon": -121.7728,
		"baseLat": 45.29689,
		"baseLon": -121.76026,
		"top": 1529,
		"base": 1113,
		"runs": 70,
		"levels": {
			"easy": 13,
			"intermediate": 8,
			"advanced": 38,
			"expert": 11
		},
		"mix": {
			"easy": .32,
			"intermediate": .14,
			"advanced": .44,
			"expert": .1
		},
		"lifts": {
			"chair": 4,
			"surface": 4,
			"carpet": 1
		},
		"longestRun": 1735,
		"litRuns": 31,
		"site": "https://skibowl.com/winter/",
		"statusFeed": "none",
		"season": {
			"open": "12-21",
			"close": "04-15",
			"set": true
		},
		"price": {
			"currency": "USD",
			"adult": 72,
			"season": "2026-27",
			"sources": ["https://skibowl.com/tickets-passes/daily-lift-tickets/"],
			"checked": "2026-12-28",
			"child": 52
		},
		"passes": [],
		"part": 2,
		"cams": "https://skibowl.com/winter-condition-and-lift-status/"
	},
	{
		"id": "timberlinelodge",
		"name": "Timberline Lodge",
		"prov": "OR",
		"town": null,
		"region": "cascades",
		"lat": 45.33099,
		"lon": -121.72409,
		"baseLat": 45.30331,
		"baseLon": -121.74589,
		"top": 2588,
		"base": 1214,
		"runs": 52,
		"levels": {
			"easy": 10,
			"intermediate": 23,
			"advanced": 18,
			"expert": 1
		},
		"mix": {
			"easy": .24,
			"intermediate": .52,
			"advanced": .23
		},
		"lifts": {
			"chair": 8,
			"surface": 3
		},
		"longestRun": 7372,
		"litRuns": 10,
		"site": "https://www.timberlinelodge.com/",
		"statusFeed": "none",
		"season": {
			"open": "12-01",
			"close": "04-15"
		},
		"price": {
			"currency": "USD",
			"adult": 161,
			"season": "2026-27",
			"sources": ["https://timberlinelodge.com/mountain/lift-tickets/"],
			"checked": "2026-12-28",
			"weekday": 129,
			"child": 101
		},
		"passes": [],
		"part": 2
	},
	{
		"id": "bachelor",
		"name": "Mt. Bachelor",
		"prov": "OR",
		"town": null,
		"region": "cascades",
		"lat": 43.98421,
		"lon": -121.68382,
		"baseLat": 43.99226,
		"baseLon": -121.65879,
		"top": 2727,
		"base": 1738,
		"runs": 123,
		"levels": {
			"easy": 21,
			"intermediate": 58,
			"advanced": 36,
			"expert": 5,
			"park": 1,
			"unrated": 2
		},
		"mix": {
			"easy": .16,
			"intermediate": .54,
			"advanced": .28,
			"park": .01
		},
		"lifts": {
			"chair": 12,
			"carpet": 2
		},
		"longestRun": 4586,
		"litRuns": 0,
		"site": "https://www.mtbachelor.com/",
		"statusFeed": "none",
		"season": {
			"open": "12-01",
			"close": "04-15"
		},
		"price": {
			"currency": "USD",
			"season": "unknown",
			"sources": [],
			"checked": "2026-12-28"
		},
		"passes": ["Ikon"],
		"part": 2
	},
	{
		"id": "hoodmeadows",
		"name": "Mt. Hood Meadows",
		"prov": "OR",
		"town": null,
		"region": "cascades",
		"lat": 45.33983,
		"lon": -121.65936,
		"baseLat": 45.33029,
		"baseLon": -121.6647,
		"top": 2226,
		"base": 1382,
		"runs": 120,
		"levels": {
			"easy": 14,
			"intermediate": 43,
			"advanced": 35,
			"expert": 28
		},
		"mix": {
			"easy": .15,
			"intermediate": .45,
			"advanced": .22,
			"expert": .18
		},
		"lifts": {
			"chair": 10,
			"carpet": 1
		},
		"longestRun": 2988,
		"litRuns": 28,
		"site": "https://www.skihood.com/",
		"statusFeed": "none",
		"season": {
			"open": "12-01",
			"close": "04-15"
		},
		"price": {
			"currency": "USD",
			"season": "unknown",
			"sources": [],
			"checked": "2026-12-28"
		},
		"passes": ["Indy"],
		"part": 2
	},
	{
		"id": "cooperspur",
		"name": "Cooper Spur",
		"prov": "OR",
		"town": null,
		"region": "cascades",
		"lat": 45.41072,
		"lon": -121.60712,
		"baseLat": 45.41216,
		"baseLon": -121.60532,
		"top": 1300,
		"base": 1199,
		"runs": 9,
		"levels": {
			"easy": 2,
			"intermediate": 6,
			"advanced": 1
		},
		"mix": {
			"easy": .3,
			"intermediate": .66,
			"advanced": .05
		},
		"lifts": { "chair": 1 },
		"longestRun": 569,
		"litRuns": 0,
		"site": "https://cooperspur.com/",
		"statusFeed": "none",
		"season": {
			"open": "12-12",
			"close": "03-07"
		},
		"price": {
			"currency": "USD",
			"adult": 54,
			"season": "2026-27",
			"sources": ["https://cooperspur.com/downhill-riding/"],
			"checked": "2026-12-28",
			"child": 41
		},
		"passes": ["Indy"],
		"part": 2
	},
	{
		"id": "crystal",
		"name": "Crystal Mountain",
		"prov": "WA",
		"town": null,
		"region": "cascades",
		"lat": 46.93295,
		"lon": -121.48744,
		"baseLat": 46.93363,
		"baseLon": -121.4738,
		"top": 2124,
		"base": 1338,
		"runs": 134,
		"levels": {
			"easy": 8,
			"intermediate": 40,
			"advanced": 35,
			"expert": 50,
			"unrated": 1
		},
		"mix": {
			"easy": .11,
			"intermediate": .35,
			"advanced": .3,
			"expert": .22,
			"unrated": .02
		},
		"lifts": {
			"chair": 9,
			"gondola": 1,
			"carpet": 1
		},
		"longestRun": 3023,
		"litRuns": 0,
		"site": "https://www.crystalmountainresort.com/",
		"statusFeed": "runs",
		"season": {
			"open": "12-01",
			"close": "04-15"
		},
		"price": {
			"currency": "USD",
			"season": "unknown",
			"sources": [],
			"checked": "2026-12-28"
		},
		"passes": ["Ikon"],
		"part": 2
	},
	{
		"id": "alpental",
		"name": "Alpental",
		"prov": "WA",
		"town": null,
		"region": "cascades",
		"lat": 47.44109,
		"lon": -121.43587,
		"baseLat": 47.44488,
		"baseLon": -121.42637,
		"top": 1659,
		"base": 958,
		"runs": 37,
		"levels": {
			"easy": 1,
			"intermediate": 8,
			"advanced": 16,
			"expert": 11,
			"unrated": 1
		},
		"mix": {
			"easy": .03,
			"intermediate": .27,
			"advanced": .4,
			"expert": .28,
			"unrated": .01
		},
		"lifts": {
			"chair": 5,
			"carpet": 1
		},
		"longestRun": 1310,
		"litRuns": 1,
		"site": "https://summitatsnoqualmie.com/",
		"statusFeed": "none",
		"season": {
			"open": "12-26",
			"close": "04-15",
			"set": true
		},
		"price": {
			"currency": "USD",
			"season": "unknown",
			"sources": [],
			"checked": "2026-12-28"
		},
		"passes": ["Ikon"],
		"part": 2
	},
	{
		"id": "threesummits",
		"name": "The Summit at Snoqualmie",
		"prov": "WA",
		"town": "Snoqualmie Pass",
		"region": "cascades",
		"lat": 47.40314,
		"lon": -121.41182,
		"baseLat": 47.42503,
		"baseLon": -121.41706,
		"top": 1182,
		"base": 808,
		"runs": 86,
		"levels": {
			"easy": 15,
			"intermediate": 39,
			"advanced": 32
		},
		"mix": {
			"easy": .2,
			"intermediate": .55,
			"advanced": .25,
			"unrated": .01
		},
		"lifts": {
			"chair": 15,
			"carpet": 5
		},
		"longestRun": 1420,
		"litRuns": 0,
		"site": "https://www.summitatsnoqualmie.com/",
		"statusFeed": "none",
		"season": {
			"open": "12-01",
			"close": "04-15"
		},
		"price": {
			"currency": "USD",
			"season": "unknown",
			"sources": [],
			"checked": "2026-12-28"
		},
		"passes": ["Ikon"],
		"part": 2,
		"cams": "https://www.summitatsnoqualmie.com/webcams#mobile-app-callout-anchor"
	},
	{
		"id": "whitepass",
		"name": "White Pass",
		"prov": "WA",
		"town": null,
		"region": "cascades",
		"lat": 46.62152,
		"lon": -121.39775,
		"baseLat": 46.638,
		"baseLon": -121.38941,
		"top": 1988,
		"base": 1369,
		"runs": 70,
		"levels": {
			"easy": 14,
			"intermediate": 24,
			"advanced": 14,
			"expert": 18
		},
		"mix": {
			"easy": .27,
			"intermediate": .5,
			"advanced": .13,
			"expert": .1
		},
		"lifts": {
			"chair": 5,
			"surface": 1,
			"carpet": 2
		},
		"longestRun": 3116,
		"litRuns": 5,
		"site": "https://www.skiwhitepass.com",
		"statusFeed": "none",
		"season": {
			"open": "12-01",
			"close": "04-15"
		},
		"price": {
			"currency": "USD",
			"adult": 93,
			"season": "unknown",
			"sources": ["https://skiwhitepass.com/the-mountain/lift-tickets"],
			"checked": "2026-12-28",
			"weekday": 72
		},
		"passes": ["Indy"],
		"part": 2,
		"cams": "https://skiwhitepass.com/mountain-cams"
	},
	{
		"id": "missionridge",
		"name": "Mission Ridge",
		"prov": "WA",
		"town": null,
		"region": "cascades",
		"lat": 47.28337,
		"lon": -120.40972,
		"baseLat": 47.29144,
		"baseLon": -120.39922,
		"top": 2064,
		"base": 1402,
		"runs": 58,
		"levels": {
			"easy": 3,
			"intermediate": 24,
			"advanced": 14,
			"expert": 17
		},
		"mix": {
			"easy": .08,
			"intermediate": .55,
			"advanced": .23,
			"expert": .12,
			"unrated": .02
		},
		"lifts": {
			"chair": 4,
			"surface": 2,
			"carpet": 1
		},
		"longestRun": 2798,
		"litRuns": 5,
		"site": "https://missionridge.com",
		"statusFeed": "none",
		"season": {
			"open": "12-01",
			"close": "04-15"
		},
		"price": {
			"currency": "USD",
			"season": "unknown",
			"sources": [],
			"checked": "2026-12-28"
		},
		"passes": [],
		"part": 2,
		"cams": "https://www.missionridge.com/mountain-report#webcam"
	},
	{
		"id": "anthonylakes",
		"name": "Anthony Lakes",
		"prov": "OR",
		"town": null,
		"region": "cascades",
		"lat": 44.95937,
		"lon": -118.23954,
		"baseLat": 44.96384,
		"baseLon": -118.23479,
		"top": 2417,
		"base": 2174,
		"runs": 21,
		"levels": {
			"easy": 4,
			"intermediate": 8,
			"advanced": 9
		},
		"mix": {
			"easy": .33,
			"intermediate": .33,
			"advanced": .34
		},
		"lifts": {
			"chair": 1,
			"surface": 1
		},
		"longestRun": 1553,
		"litRuns": 0,
		"site": "https://anthonylakes.com/",
		"statusFeed": "none",
		"season": {
			"open": "12-01",
			"close": "04-15",
			"days": [
				0,
				4,
				5,
				6
			]
		},
		"price": {
			"currency": "USD",
			"adult": 30,
			"season": "unknown",
			"sources": ["https://anthonylakes.com/winter/day-tickets/"],
			"checked": "2026-12-28"
		},
		"passes": [],
		"part": 2
	},
	{
		"id": "bluewood",
		"name": "Bluewood",
		"prov": "WA",
		"town": null,
		"region": "cascades",
		"lat": 46.07604,
		"lon": -117.8523,
		"baseLat": 46.08243,
		"baseLon": -117.85091,
		"top": 1727,
		"base": 1386,
		"runs": 27,
		"levels": {
			"easy": 5,
			"intermediate": 11,
			"advanced": 11
		},
		"mix": {
			"easy": .27,
			"intermediate": .46,
			"advanced": .27
		},
		"lifts": {
			"chair": 2,
			"carpet": 2
		},
		"longestRun": 3138,
		"litRuns": 0,
		"site": "https://www.bluewood.com",
		"statusFeed": "none",
		"season": {
			"open": "12-01",
			"close": "04-15"
		},
		"price": {
			"currency": "USD",
			"adult": 75,
			"season": "2026-27",
			"sources": ["https://bluewood.com/tickets"],
			"checked": "2026-12-28",
			"weekday": 59
		},
		"passes": ["Indy"],
		"part": 3
	},
	{
		"id": "brundage",
		"name": "Brundage Mountain",
		"prov": "ID",
		"town": null,
		"region": "northrockies",
		"lat": 45.00141,
		"lon": -116.14323,
		"baseLat": 45.00299,
		"baseLon": -116.15784,
		"top": 2318,
		"base": 1792,
		"runs": 77,
		"levels": {
			"easy": 20,
			"intermediate": 22,
			"advanced": 28,
			"expert": 7
		},
		"mix": {
			"easy": .29,
			"intermediate": .4,
			"advanced": .28,
			"expert": .03
		},
		"lifts": {
			"chair": 5,
			"carpet": 1
		},
		"longestRun": 4838,
		"litRuns": 0,
		"site": "https://brundage.com/",
		"statusFeed": "none",
		"season": {
			"open": "12-05",
			"close": "04-08"
		},
		"price": {
			"currency": "USD",
			"season": "unknown",
			"sources": [],
			"checked": "2026-12-28"
		},
		"passes": ["Indy"],
		"part": 3
	},
	{
		"id": "tamarack",
		"name": "Tamarack",
		"prov": "ID",
		"town": null,
		"region": "northrockies",
		"lat": 44.68512,
		"lon": -116.14284,
		"baseLat": 44.67319,
		"baseLon": -116.12224,
		"top": 2328,
		"base": 1488,
		"runs": 72,
		"levels": {
			"easy": 17,
			"intermediate": 25,
			"advanced": 28,
			"expert": 2
		},
		"mix": {
			"easy": .23,
			"intermediate": .39,
			"advanced": .32,
			"expert": .06
		},
		"lifts": {
			"chair": 5,
			"surface": 1,
			"carpet": 1
		},
		"longestRun": 4597,
		"litRuns": 0,
		"site": "https://tamarackidaho.com",
		"statusFeed": "none",
		"season": {
			"open": "12-05",
			"close": "04-08"
		},
		"price": {
			"currency": "USD",
			"season": "unknown",
			"sources": [],
			"checked": "2026-12-28"
		},
		"passes": ["Ikon", "Indy"],
		"part": 3,
		"cams": "https://tamarackidaho.com/about/webcams"
	},
	{
		"id": "bogusbasin",
		"name": "Bogus Basin",
		"prov": "ID",
		"town": null,
		"region": "northrockies",
		"lat": 43.76893,
		"lon": -116.08565,
		"baseLat": 43.76379,
		"baseLon": -116.10668,
		"top": 2304,
		"base": 1758,
		"runs": 106,
		"levels": {
			"easy": 10,
			"intermediate": 49,
			"advanced": 31,
			"expert": 16
		},
		"mix": {
			"easy": .1,
			"intermediate": .48,
			"advanced": .25,
			"expert": .16
		},
		"lifts": {
			"chair": 7,
			"carpet": 4
		},
		"longestRun": 2528,
		"litRuns": 46,
		"site": "https://bogusbasin.org",
		"statusFeed": "none",
		"season": {
			"open": "12-05",
			"close": "04-08"
		},
		"price": {
			"currency": "USD",
			"season": "unknown",
			"sources": [],
			"checked": "2026-12-28"
		},
		"passes": [],
		"part": 3,
		"cams": "https://bogusbasin.org/your-mountain/conditions-webcams/"
	},
	{
		"id": "sunvalleybald",
		"name": "Sun Valley Bald Mountain",
		"prov": "ID",
		"town": "Ketchum",
		"region": "northrockies",
		"lat": 43.66179,
		"lon": -114.38945,
		"baseLat": 43.67089,
		"baseLon": -114.36848,
		"top": 2789,
		"base": 1756,
		"runs": 103,
		"levels": {
			"easy": 29,
			"intermediate": 32,
			"advanced": 33,
			"expert": 9
		},
		"mix": {
			"easy": .37,
			"intermediate": .21,
			"advanced": .33,
			"expert": .09
		},
		"lifts": {
			"chair": 10,
			"gondola": 1,
			"carpet": 1
		},
		"longestRun": 3116,
		"litRuns": 0,
		"site": "https://www.sunvalley.com/",
		"statusFeed": "none",
		"season": {
			"open": "11-26",
			"close": "04-08"
		},
		"price": {
			"currency": "USD",
			"season": "unknown",
			"sources": [],
			"checked": "2026-12-28"
		},
		"passes": ["Ikon", "Mountain Collective"],
		"part": 3,
		"cams": "https://www.sunvalley.com/the-mountain/web-cams"
	},
	{
		"id": "sunvalleydollar",
		"name": "Sun Valley Dollar Mountain",
		"prov": "ID",
		"town": "Sun Valley",
		"region": "northrockies",
		"lat": 43.68253,
		"lon": -114.34375,
		"baseLat": 43.69033,
		"baseLon": -114.34673,
		"top": 2006,
		"base": 1811,
		"runs": 22,
		"levels": {
			"easy": 13,
			"intermediate": 7,
			"advanced": 2
		},
		"mix": {
			"easy": .57,
			"intermediate": .3,
			"advanced": .1,
			"unrated": .03
		},
		"lifts": { "chair": 4 },
		"longestRun": 1259,
		"litRuns": 0,
		"site": "https://www.sunvalley.com/",
		"statusFeed": "none",
		"season": {
			"open": "12-05",
			"close": "04-08"
		},
		"price": {
			"currency": "USD",
			"season": "unknown",
			"sources": [],
			"checked": "2026-12-28"
		},
		"passes": ["Ikon", "Mountain Collective"],
		"part": 3,
		"cams": "https://www.sunvalley.com/the-mountain/web-cams"
	},
	{
		"id": "montanasnowbowl",
		"name": "Montana Snowbowl",
		"prov": "MT",
		"town": null,
		"region": "northrockies",
		"lat": 47.02295,
		"lon": -114.00613,
		"baseLat": 47.01366,
		"baseLon": -114.00047,
		"top": 2296,
		"base": 1523,
		"runs": 58,
		"levels": {
			"easy": 16,
			"intermediate": 21,
			"advanced": 20,
			"expert": 1
		},
		"mix": {
			"easy": .38,
			"intermediate": .35,
			"advanced": .28
		},
		"lifts": {
			"chair": 4,
			"surface": 2
		},
		"longestRun": 2975,
		"litRuns": 0,
		"site": "https://montanasnowbowl.com/",
		"statusFeed": "none",
		"season": {
			"open": "12-11",
			"close": "04-08",
			"set": true
		},
		"price": {
			"currency": "USD",
			"adult": 85,
			"season": "2026-27",
			"sources": ["https://montanasnowbowl.com/lift-tickets/"],
			"checked": "2026-12-28",
			"weekday": 78,
			"child": 38
		},
		"passes": ["Indy"],
		"part": 3,
		"cams": "https://montanasnowbowl.com/sbblog/base-web-cam/"
	},
	{
		"id": "losttrail",
		"name": "Lost Trail",
		"prov": "ID",
		"town": null,
		"region": "northrockies",
		"lat": 45.69638,
		"lon": -113.95749,
		"baseLat": 45.7063,
		"baseLon": -113.94386,
		"top": 2484,
		"base": 1960,
		"runs": 69,
		"levels": {
			"easy": 11,
			"intermediate": 25,
			"advanced": 15,
			"expert": 18
		},
		"mix": {
			"easy": .2,
			"intermediate": .52,
			"advanced": .2,
			"expert": .08
		},
		"lifts": {
			"chair": 5,
			"surface": 3
		},
		"longestRun": 1959,
		"litRuns": 0,
		"site": "https://losttrail.com/trail-map/",
		"statusFeed": "none",
		"season": {
			"open": "12-05",
			"close": "04-08",
			"days": [
				0,
				1,
				4,
				5,
				6
			]
		},
		"price": {
			"currency": "USD",
			"adult": 75,
			"season": "2026-27",
			"sources": ["https://losttrail.com/day-tickets/"],
			"checked": "2026-12-28",
			"weekday": 60,
			"child": 58
		},
		"passes": ["Indy"],
		"part": 3
	},
	{
		"id": "discovery",
		"name": "Discovery",
		"prov": "MT",
		"town": null,
		"region": "northrockies",
		"lat": 46.26386,
		"lon": -113.25218,
		"baseLat": 46.27759,
		"baseLon": -113.28335,
		"top": 2485,
		"base": 1742,
		"runs": 64,
		"levels": {
			"easy": 10,
			"intermediate": 21,
			"advanced": 15,
			"expert": 18
		},
		"mix": {
			"easy": .2,
			"intermediate": .43,
			"advanced": .24,
			"expert": .13
		},
		"lifts": {
			"chair": 7,
			"carpet": 1
		},
		"longestRun": 1966,
		"litRuns": 0,
		"site": "https://www.skidiscovery.com/",
		"statusFeed": "none",
		"season": {
			"open": "12-04",
			"close": "04-04"
		},
		"price": {
			"currency": "USD",
			"season": "unknown",
			"sources": [],
			"checked": "2026-12-28"
		},
		"passes": [],
		"part": 3
	},
	{
		"id": "greatdivide",
		"name": "Great Divide",
		"prov": "MT",
		"town": "Marysville",
		"region": "northrockies",
		"lat": 46.75121,
		"lon": -112.32608,
		"baseLat": 46.7523,
		"baseLon": -112.31295,
		"top": 2194,
		"base": 1769,
		"runs": 125,
		"levels": {
			"easy": 10,
			"intermediate": 59,
			"advanced": 39,
			"expert": 17
		},
		"mix": {
			"easy": .05,
			"intermediate": .61,
			"advanced": .24,
			"expert": .09
		},
		"lifts": {
			"chair": 5,
			"surface": 1
		},
		"longestRun": 2188,
		"litRuns": 0,
		"site": "https://www.skigd.com/",
		"statusFeed": "none",
		"season": {
			"open": "11-22",
			"close": "04-08",
			"set": true
		},
		"price": {
			"currency": "USD",
			"adult": 65,
			"season": "2026-27",
			"sources": ["https://www.skigd.com/lift-tickets"],
			"checked": "2026-12-28",
			"child": 30
		},
		"passes": [],
		"part": 3,
		"cams": "https://www.skigd.com/webcam"
	},
	{
		"id": "bigsky",
		"name": "Big Sky",
		"prov": "MT",
		"town": "Big Sky",
		"region": "northrockies",
		"lat": 45.28407,
		"lon": -111.40994,
		"baseLat": 45.28293,
		"baseLon": -111.40119,
		"top": 3400,
		"base": 2077,
		"runs": 322,
		"levels": {
			"easy": 60,
			"intermediate": 89,
			"advanced": 113,
			"expert": 60
		},
		"mix": {
			"easy": .26,
			"intermediate": .36,
			"advanced": .27,
			"expert": .11
		},
		"lifts": {
			"chair": 25,
			"gondola": 4,
			"surface": 8,
			"carpet": 6
		},
		"longestRun": 5127,
		"litRuns": 0,
		"site": "https://bigskyresort.com",
		"statusFeed": "none",
		"season": {
			"open": "11-25",
			"close": "04-11"
		},
		"price": {
			"currency": "USD",
			"season": "unknown",
			"sources": [],
			"checked": "2026-12-28"
		},
		"passes": ["Ikon", "Mountain Collective"],
		"part": 3
	},
	{
		"id": "grandtarghee",
		"name": "Grand Targhee",
		"prov": "WY",
		"town": null,
		"region": "northrockies",
		"lat": 43.78342,
		"lon": -110.94281,
		"baseLat": 43.79025,
		"baseLon": -110.95818,
		"top": 3e3,
		"base": 2318,
		"runs": 94,
		"levels": {
			"easy": 18,
			"intermediate": 40,
			"advanced": 30,
			"expert": 6
		},
		"mix": {
			"easy": .19,
			"intermediate": .51,
			"advanced": .28,
			"expert": .02
		},
		"lifts": {
			"chair": 5,
			"carpet": 1
		},
		"longestRun": 4133,
		"litRuns": 0,
		"site": "https://www.grandtarghee.com/",
		"statusFeed": "none",
		"season": {
			"open": "12-05",
			"close": "04-08"
		},
		"price": {
			"currency": "USD",
			"season": "unknown",
			"sources": [],
			"checked": "2026-12-28"
		},
		"passes": ["Mountain Collective"],
		"part": 3,
		"cams": "https://www.grandtarghee.com/mountain/reports-hours/webcams"
	},
	{
		"id": "stevenspass",
		"name": "Stevens Pass",
		"prov": "WA",
		"town": null,
		"region": "cascades",
		"lat": 47.73489,
		"lon": -121.0886,
		"baseLat": 47.74433,
		"baseLon": -121.09249,
		"top": 1727,
		"base": 1166,
		"runs": 75,
		"levels": {
			"easy": 5,
			"intermediate": 26,
			"advanced": 24,
			"expert": 19,
			"unrated": 1
		},
		"mix": {
			"easy": .11,
			"intermediate": .47,
			"advanced": .2,
			"expert": .19,
			"unrated": .02
		},
		"lifts": {
			"chair": 10,
			"surface": 2,
			"carpet": 2
		},
		"longestRun": 1605,
		"litRuns": 18,
		"site": "https://www.stevenspass.com/site",
		"statusFeed": "none",
		"season": {
			"open": "12-01",
			"close": "04-15"
		},
		"price": {
			"currency": "USD",
			"season": "unknown",
			"sources": [],
			"checked": "2026-12-28"
		},
		"passes": ["Epic"],
		"part": 4
	},
	{
		"id": "louploupbowl",
		"name": "Loup Loup",
		"prov": "WA",
		"town": null,
		"region": "cascades",
		"lat": 48.39185,
		"lon": -119.91832,
		"baseLat": 48.3934,
		"baseLon": -119.91065,
		"top": 1611,
		"base": 1239,
		"runs": 14,
		"levels": {
			"easy": 6,
			"intermediate": 1,
			"advanced": 7
		},
		"mix": {
			"easy": .54,
			"intermediate": .04,
			"advanced": .42
		},
		"lifts": {
			"chair": 1,
			"surface": 2
		},
		"longestRun": 2016,
		"litRuns": 0,
		"site": "https://skitheloup.org/",
		"statusFeed": "none",
		"season": {
			"open": "12-28",
			"close": "04-15",
			"set": true,
			"days": [
				0,
				3,
				5,
				6
			]
		},
		"price": {
			"currency": "USD",
			"season": "unknown",
			"sources": [],
			"checked": "2026-12-28"
		},
		"passes": ["Indy"],
		"part": 4
	},
	{
		"id": "baker",
		"name": "Mt Baker",
		"prov": "WA",
		"town": null,
		"region": "cascades",
		"lat": 48.85477,
		"lon": -121.66648,
		"baseLat": 48.8578,
		"baseLon": -121.66007,
		"top": 1555,
		"base": 1106,
		"runs": 37,
		"levels": {
			"easy": 6,
			"intermediate": 16,
			"advanced": 9,
			"expert": 6
		},
		"mix": {
			"easy": .16,
			"intermediate": .42,
			"advanced": .16,
			"expert": .25
		},
		"lifts": {
			"chair": 8,
			"surface": 2
		},
		"longestRun": 1098,
		"litRuns": 0,
		"site": "https://www.mtbaker.us/",
		"statusFeed": "none",
		"season": {
			"open": "12-19",
			"close": "04-15"
		},
		"price": {
			"currency": "USD",
			"season": "unknown",
			"sources": [],
			"checked": "2026-12-28"
		},
		"passes": [],
		"part": 4
	},
	{
		"id": "manning",
		"name": "Manning Park",
		"prov": "BC",
		"town": "Manning Park",
		"region": "west",
		"lat": 49.07264,
		"lon": -120.91618,
		"baseLat": 49.06661,
		"baseLon": -120.91532,
		"top": 1781,
		"base": 1358,
		"runs": 37,
		"levels": {
			"easy": 10,
			"intermediate": 12,
			"advanced": 15
		},
		"mix": {
			"easy": .31,
			"intermediate": .32,
			"advanced": .37
		},
		"lifts": {
			"chair": 2,
			"surface": 2,
			"carpet": 1
		},
		"longestRun": 1455,
		"litRuns": 0,
		"site": "https://www.manningpark.com/",
		"statusFeed": "none",
		"season": {
			"open": "12-19",
			"close": "04-05",
			"set": true
		},
		"price": {
			"currency": "CAD",
			"season": "unknown",
			"sources": [],
			"checked": "2026-12-28"
		},
		"passes": ["Indy"],
		"lidar": 0,
		"statusNote": "This hill's terms ask apps not to reuse its report, so we link to it instead.",
		"part": 4,
		"cams": "https://manningpark.com/webcams/"
	},
	{
		"id": "baldyfamily",
		"name": "Baldy",
		"prov": "BC",
		"town": null,
		"region": "west",
		"lat": 49.15866,
		"lon": -119.24277,
		"baseLat": 49.15344,
		"baseLon": -119.23601,
		"top": 2118,
		"base": 1732,
		"runs": 37,
		"levels": {
			"easy": 10,
			"intermediate": 16,
			"advanced": 9,
			"unrated": 2
		},
		"mix": {
			"easy": .4,
			"intermediate": .36,
			"advanced": .24
		},
		"lifts": {
			"chair": 2,
			"carpet": 1
		},
		"longestRun": 3441,
		"litRuns": 0,
		"site": "https://baldyresort.com/",
		"statusFeed": "none",
		"season": {
			"open": "11-25",
			"close": "04-20"
		},
		"price": {
			"currency": "CAD",
			"adult": 89,
			"season": "2026-27",
			"sources": ["https://baldyresort.com/lift-tickets/"],
			"checked": "2026-12-28",
			"weekday": 72
		},
		"passes": ["Indy"],
		"lidar": .55,
		"part": 4,
		"cams": "https://baldyresort.com/baldy-weather-cams/#webcams"
	},
	{
		"id": "seymour",
		"name": "Mt Seymour",
		"prov": "BC",
		"town": "North Vancouver",
		"region": "west",
		"lat": 49.37115,
		"lon": -122.94486,
		"baseLat": 49.36735,
		"baseLon": -122.94542,
		"top": 1247,
		"base": 930,
		"runs": 44,
		"levels": {
			"easy": 7,
			"intermediate": 23,
			"advanced": 11,
			"unrated": 3
		},
		"mix": {
			"easy": .26,
			"intermediate": .51,
			"advanced": .2,
			"unrated": .02
		},
		"lifts": {
			"chair": 3,
			"surface": 1,
			"carpet": 1
		},
		"longestRun": 1586,
		"litRuns": 18,
		"site": "https://mtseymour.ca/",
		"statusFeed": "runs",
		"season": {
			"open": "12-19",
			"close": "04-11"
		},
		"price": {
			"currency": "CAD",
			"season": "unknown",
			"sources": [],
			"checked": "2026-12-28"
		},
		"passes": [],
		"lidar": .11,
		"part": 4
	},
	{
		"id": "grouse",
		"name": "Grouse Mountain",
		"prov": "BC",
		"town": "North Vancouver",
		"region": "west",
		"lat": 49.37928,
		"lon": -123.08403,
		"baseLat": 49.37261,
		"baseLon": -123.09955,
		"top": 1202,
		"base": 861,
		"runs": 47,
		"levels": {
			"easy": 9,
			"intermediate": 22,
			"advanced": 8,
			"expert": 8
		},
		"mix": {
			"easy": .15,
			"intermediate": .55,
			"advanced": .2,
			"expert": .09
		},
		"lifts": {
			"chair": 4,
			"gondola": 2,
			"surface": 1,
			"carpet": 1
		},
		"longestRun": 1143,
		"litRuns": 17,
		"site": "https://www.grousemountain.com/",
		"statusFeed": "runs",
		"season": {
			"open": "12-10",
			"close": "04-05"
		},
		"price": {
			"currency": "CAD",
			"adult": 107,
			"season": "unknown",
			"sources": ["https://www.grousemountain.com/products/lift-tickets"],
			"checked": "2026-12-28",
			"child": 49
		},
		"passes": ["Ikon"],
		"lidar": .2,
		"part": 4,
		"cams": "https://www.grousemountain.com/web-cams"
	},
	{
		"id": "apex",
		"name": "Apex Mountain",
		"prov": "BC",
		"town": "Penticton",
		"region": "west",
		"lat": 49.38348,
		"lon": -119.91425,
		"baseLat": 49.38963,
		"baseLon": -119.90049,
		"top": 2167,
		"base": 1603,
		"runs": 64,
		"levels": {
			"easy": 13,
			"intermediate": 21,
			"advanced": 24,
			"expert": 6
		},
		"mix": {
			"easy": .3,
			"intermediate": .37,
			"advanced": .27,
			"expert": .06
		},
		"lifts": {
			"chair": 2,
			"surface": 1,
			"carpet": 1
		},
		"longestRun": 4460,
		"litRuns": 0,
		"site": "https://apexresort.com/",
		"statusFeed": "none",
		"season": {
			"open": "12-18",
			"close": "04-20",
			"set": true
		},
		"price": {
			"currency": "CAD",
			"season": "unknown",
			"sources": [],
			"checked": "2026-12-28"
		},
		"passes": ["Indy"],
		"lidar": .16,
		"part": 4
	},
	{
		"id": "sasquatch",
		"name": "Sasquatch Mountain",
		"prov": "BC",
		"town": "Agassiz",
		"region": "west",
		"lat": 49.38508,
		"lon": -121.9406,
		"baseLat": 49.38063,
		"baseLon": -121.93498,
		"top": 1316,
		"base": 975,
		"runs": 38,
		"levels": {
			"easy": 7,
			"intermediate": 10,
			"advanced": 17,
			"expert": 3,
			"unrated": 1
		},
		"mix": {
			"easy": .25,
			"intermediate": .34,
			"advanced": .33,
			"expert": .05,
			"unrated": .03
		},
		"lifts": {
			"chair": 3,
			"carpet": 2
		},
		"longestRun": 1316,
		"litRuns": 0,
		"site": "https://sasquatchmountain.ca/",
		"statusFeed": "none",
		"season": {
			"open": "12-10",
			"close": "04-05"
		},
		"price": {
			"currency": "CAD",
			"adult": 109,
			"season": "2026-27",
			"sources": ["https://sasquatchmountain.ca/lift-ticket/"],
			"checked": "2026-12-28",
			"weekday": 69,
			"child": 89
		},
		"passes": ["Indy"],
		"lidar": 1,
		"part": 4,
		"cams": "https://sasquatchmountain.ca/webcams/"
	},
	{
		"id": "cypress",
		"name": "Cypress Mountain",
		"prov": "BC",
		"town": "West Vancouver",
		"region": "west",
		"lat": 49.39759,
		"lon": -123.20136,
		"baseLat": 49.39729,
		"baseLon": -123.20358,
		"top": 1426,
		"base": 824,
		"runs": 65,
		"levels": {
			"easy": 9,
			"intermediate": 24,
			"advanced": 19,
			"expert": 13
		},
		"mix": {
			"easy": .22,
			"intermediate": .41,
			"advanced": .23,
			"expert": .13,
			"unrated": .02
		},
		"lifts": { "chair": 6 },
		"longestRun": 2216,
		"litRuns": 23,
		"site": "https://cypressmountain.com/",
		"statusFeed": "none",
		"season": {
			"open": "12-10",
			"close": "04-05"
		},
		"price": {
			"currency": "CAD",
			"adult": 119,
			"season": "unknown",
			"sources": ["https://www.cypressmountain.com/downhill-tickets"],
			"checked": "2026-12-28"
		},
		"passes": ["Ikon"],
		"lidar": .5,
		"part": 4
	},
	{
		"id": "bigwhite",
		"name": "Big White",
		"prov": "BC",
		"town": "Kelowna",
		"region": "west",
		"lat": 49.73746,
		"lon": -118.94687,
		"baseLat": 49.71672,
		"baseLon": -118.91855,
		"top": 2265,
		"base": 1515,
		"runs": 106,
		"levels": {
			"easy": 27,
			"intermediate": 41,
			"advanced": 34,
			"expert": 4
		},
		"mix": {
			"easy": .3,
			"intermediate": .4,
			"advanced": .27,
			"expert": .02
		},
		"lifts": {
			"chair": 10,
			"gondola": 1,
			"surface": 2,
			"carpet": 2
		},
		"longestRun": 3480,
		"litRuns": 7,
		"site": "https://www.bigwhite.com/",
		"statusFeed": "runs",
		"season": {
			"open": "12-03",
			"close": "04-20",
			"set": true
		},
		"price": {
			"currency": "CAD",
			"adult": 174,
			"season": "2026-27",
			"sources": ["https://www.bigwhite.com/tickets-passes/lift-tickets"],
			"checked": "2026-12-28",
			"weekday": 159
		},
		"passes": ["Indy"],
		"lidar": 0,
		"part": 4,
		"cams": "https://www.bigwhite.com/mountain-conditions/webcams"
	},
	{
		"id": "mtwashington",
		"name": "Mount Washington",
		"prov": "BC",
		"town": "Courtenay",
		"region": "west",
		"lat": 49.7508,
		"lon": -125.29822,
		"baseLat": 49.7411,
		"baseLon": -125.31144,
		"top": 1568,
		"base": 1081,
		"runs": 114,
		"levels": {
			"easy": 14,
			"intermediate": 34,
			"advanced": 34,
			"expert": 19,
			"unrated": 13
		},
		"mix": {
			"easy": .17,
			"intermediate": .34,
			"advanced": .2,
			"expert": .1,
			"unrated": .19
		},
		"lifts": {
			"chair": 5,
			"surface": 5
		},
		"longestRun": 1954,
		"litRuns": 53,
		"site": "https://www.mountwashington.ca",
		"statusFeed": "runs",
		"season": {
			"open": "11-25",
			"close": "04-20"
		},
		"price": {
			"currency": "CAD",
			"adult": 129,
			"season": "2026-27",
			"sources": ["https://www.mountwashington.ca/purchase/alpine-lift-tickets/"],
			"checked": "2026-12-28",
			"weekday": 109
		},
		"passes": ["Indy"],
		"lidar": 0,
		"part": 5,
		"cams": "https://www.mountwashington.ca/webcams/"
	},
	{
		"id": "whistler",
		"name": "Whistler Blackcomb",
		"prov": "BC",
		"town": "Whistler",
		"region": "west",
		"lat": 50.08074,
		"lon": -122.92828,
		"baseLat": 50.09369,
		"baseLon": -122.98894,
		"top": 2250,
		"base": 653,
		"runs": 574,
		"levels": {
			"easy": 90,
			"intermediate": 144,
			"advanced": 176,
			"expert": 102,
			"unrated": 62
		},
		"mix": {
			"easy": .23,
			"intermediate": .37,
			"advanced": .29,
			"expert": .11
		},
		"lifts": {
			"chair": 17,
			"gondola": 9,
			"surface": 1,
			"carpet": 9
		},
		"longestRun": 5724,
		"litRuns": 0,
		"site": "https://www.whistlerblackcomb.com",
		"statusFeed": "none",
		"season": {
			"open": "11-25",
			"close": "04-20"
		},
		"price": {
			"currency": "CAD",
			"season": "unknown",
			"sources": [],
			"checked": "2026-12-28"
		},
		"passes": ["Epic"],
		"lidar": .09,
		"part": 5
	},
	{
		"id": "silverstar",
		"name": "SilverStar",
		"prov": "BC",
		"town": "Vernon",
		"region": "west",
		"lat": 50.37452,
		"lon": -119.04519,
		"baseLat": 50.35621,
		"baseLon": -119.06681,
		"top": 1886,
		"base": 1148,
		"runs": 150,
		"levels": {
			"easy": 25,
			"intermediate": 53,
			"advanced": 48,
			"expert": 22,
			"unrated": 2
		},
		"mix": {
			"easy": .29,
			"intermediate": .39,
			"advanced": .22,
			"expert": .09,
			"unrated": .01
		},
		"lifts": {
			"chair": 5,
			"gondola": 1,
			"surface": 1,
			"carpet": 4
		},
		"longestRun": 5263,
		"litRuns": 7,
		"site": "https://www.skisilverstar.com/",
		"statusFeed": "none",
		"season": {
			"open": "11-25",
			"close": "04-20"
		},
		"price": {
			"currency": "CAD",
			"season": "unknown",
			"sources": [],
			"checked": "2026-12-28"
		},
		"passes": ["Ikon"],
		"lidar": .29,
		"part": 5
	},
	{
		"id": "harper",
		"name": "Harper Mountain",
		"prov": "BC",
		"town": null,
		"region": "west",
		"lat": 50.7222,
		"lon": -120.13269,
		"baseLat": 50.72303,
		"baseLon": -120.14055,
		"top": 1472,
		"base": 1075,
		"runs": 16,
		"levels": {
			"easy": 1,
			"intermediate": 7,
			"advanced": 6,
			"expert": 2
		},
		"mix": {
			"easy": .03,
			"intermediate": .53,
			"advanced": .35,
			"expert": .09
		},
		"lifts": {
			"chair": 1,
			"surface": 3
		},
		"longestRun": 2290,
		"litRuns": 5,
		"site": "https://www.harpermountain.com/",
		"statusFeed": "none",
		"season": {
			"open": "11-25",
			"close": "03-28"
		},
		"price": {
			"currency": "CAD",
			"adult": 75.24,
			"season": "unknown",
			"sources": ["https://harpermountain.com/lift-tickets/"],
			"checked": "2026-12-28",
			"weekday": 63.81
		},
		"passes": [],
		"lidar": 0,
		"part": 5
	},
	{
		"id": "sunpeaks",
		"name": "Sun Peaks",
		"prov": "BC",
		"town": "Kamloops",
		"region": "west",
		"lat": 50.89107,
		"lon": -119.89394,
		"baseLat": 50.87662,
		"baseLon": -119.91274,
		"top": 2081,
		"base": 1200,
		"runs": 183,
		"levels": {
			"easy": 32,
			"intermediate": 68,
			"advanced": 68,
			"expert": 13,
			"unrated": 2
		},
		"mix": {
			"easy": .24,
			"intermediate": .44,
			"advanced": .26,
			"expert": .06
		},
		"lifts": {
			"chair": 8,
			"surface": 2,
			"carpet": 3
		},
		"longestRun": 5026,
		"litRuns": 1,
		"site": "https://www.sunpeaksresort.com/",
		"statusFeed": "runs",
		"season": {
			"open": "11-26",
			"close": "04-20",
			"set": true
		},
		"price": {
			"currency": "CAD",
			"season": "unknown",
			"sources": [],
			"checked": "2026-12-28"
		},
		"passes": ["Ikon", "Mountain Collective"],
		"lidar": 0,
		"part": 5,
		"cams": "https://www.sunpeaksresort.com/ski-ride/weather-conditions-cams/webcams"
	},
	{
		"id": "revelstoke",
		"name": "Revelstoke",
		"prov": "BC",
		"town": "Revelstoke",
		"region": "west",
		"lat": 50.96868,
		"lon": -118.12641,
		"baseLat": 50.95833,
		"baseLon": -118.16331,
		"top": 2224,
		"base": 514,
		"runs": 82,
		"levels": {
			"easy": 13,
			"intermediate": 27,
			"advanced": 32,
			"expert": 9,
			"unrated": 1
		},
		"mix": {
			"easy": .33,
			"intermediate": .33,
			"advanced": .29,
			"expert": .05
		},
		"lifts": {
			"chair": 3,
			"gondola": 2,
			"carpet": 2
		},
		"longestRun": 12344,
		"litRuns": 0,
		"site": "https://www.revelstokemountainresort.com/",
		"statusFeed": "runs",
		"season": {
			"open": "12-11",
			"close": "04-11",
			"set": true
		},
		"price": {
			"currency": "CAD",
			"adult": 229,
			"season": "2026-27",
			"sources": ["https://www.revelstokemountainresort.com/tickets-passes/winter-tickets/"],
			"checked": "2026-12-28"
		},
		"passes": ["Ikon", "Mountain Collective"],
		"lidar": 1,
		"part": 5,
		"cams": "https://www.revelstokemountainresort.com/mountain/conditions/webcams/"
	},
	{
		"id": "timothy",
		"name": "Mount Timothy",
		"prov": "BC",
		"town": null,
		"region": "west",
		"lat": 51.90878,
		"lon": -121.25335,
		"baseLat": 51.91554,
		"baseLon": -121.25285,
		"top": 1645,
		"base": 1375,
		"runs": 32,
		"levels": {
			"easy": 4,
			"intermediate": 15,
			"advanced": 7,
			"expert": 6
		},
		"mix": {
			"easy": .25,
			"intermediate": .54,
			"advanced": .09,
			"expert": .12
		},
		"lifts": {
			"chair": 1,
			"surface": 1,
			"carpet": 2
		},
		"longestRun": 2967,
		"litRuns": 0,
		"site": "https://www.skitimothy.com/",
		"statusFeed": "none",
		"season": {
			"open": "12-20",
			"close": "04-01",
			"set": true,
			"days": [
				0,
				4,
				5,
				6
			]
		},
		"price": {
			"currency": "CAD",
			"season": "unknown",
			"sources": [],
			"checked": "2026-12-28"
		},
		"passes": [],
		"lidar": 0,
		"part": 5
	},
	{
		"id": "marmot",
		"name": "Marmot Basin",
		"prov": "AB",
		"town": "Jasper",
		"region": "west",
		"lat": 52.79505,
		"lon": -118.10471,
		"baseLat": 52.80027,
		"baseLon": -118.08279,
		"top": 2505,
		"base": 1722,
		"runs": 96,
		"levels": {
			"easy": 15,
			"intermediate": 18,
			"advanced": 39,
			"expert": 23,
			"unrated": 1
		},
		"mix": {
			"easy": .22,
			"intermediate": .18,
			"advanced": .42,
			"expert": .16,
			"unrated": .02
		},
		"lifts": { "chair": 6 },
		"longestRun": 1855,
		"litRuns": 0,
		"site": "https://www.skimarmot.com",
		"statusFeed": "none",
		"season": {
			"open": "11-25",
			"close": "04-20"
		},
		"price": {
			"currency": "CAD",
			"adult": 165,
			"season": "2026-27",
			"sources": ["https://www.skimarmot.com/tickets-passes/single-multi-day/"],
			"checked": "2026-12-28"
		},
		"passes": ["Mountain Collective"],
		"lidar": .15,
		"part": 5
	},
	{
		"id": "shames",
		"name": "Shames Mountain",
		"prov": "BC",
		"town": null,
		"region": "west",
		"lat": 54.49312,
		"lon": -128.96414,
		"baseLat": 54.48521,
		"baseLon": -128.95211,
		"top": 1156,
		"base": 720,
		"runs": 29,
		"levels": {
			"easy": 7,
			"intermediate": 15,
			"advanced": 5,
			"expert": 2
		},
		"mix": {
			"easy": .22,
			"intermediate": .54,
			"advanced": .18,
			"expert": .06
		},
		"lifts": {
			"chair": 1,
			"surface": 2
		},
		"longestRun": 2647,
		"litRuns": 0,
		"site": "https://mymountaincoop.ca/",
		"statusFeed": "none",
		"season": {
			"open": "12-12",
			"close": "04-04",
			"set": true
		},
		"price": {
			"currency": "CAD",
			"adult": 95.22,
			"season": "2026-27",
			"sources": ["https://mymountaincoop.ca/tickets-passes/lift-tickets/"],
			"checked": "2026-12-28"
		},
		"passes": ["Indy"],
		"lidar": 0,
		"part": 5
	},
	{
		"id": "hudsonbay",
		"name": "Hudson Bay Mountain",
		"prov": "BC",
		"town": null,
		"region": "west",
		"lat": 54.77635,
		"lon": -127.24031,
		"baseLat": 54.77387,
		"baseLon": -127.23345,
		"top": 1669,
		"base": 1143,
		"runs": 41,
		"levels": {
			"easy": 19,
			"intermediate": 13,
			"advanced": 6,
			"expert": 3
		},
		"mix": {
			"easy": .51,
			"intermediate": .26,
			"advanced": .19,
			"expert": .04
		},
		"lifts": {
			"chair": 1,
			"surface": 3
		},
		"longestRun": 4263,
		"litRuns": 0,
		"site": "https://www.hudsonbaymountain.com/",
		"statusFeed": "none",
		"season": {
			"open": "12-05",
			"close": "04-11"
		},
		"price": {
			"currency": "CAD",
			"season": "unknown",
			"sources": [],
			"checked": "2026-12-28"
		},
		"passes": ["Indy"],
		"lidar": .71,
		"part": 5
	},
	{
		"id": "powderking",
		"name": "Powder King",
		"prov": "BC",
		"town": null,
		"region": "west",
		"lat": 55.36944,
		"lon": -122.62844,
		"baseLat": 55.36429,
		"baseLon": -122.61269,
		"top": 1522,
		"base": 955,
		"runs": 39,
		"levels": {
			"easy": 16,
			"intermediate": 14,
			"advanced": 9
		},
		"mix": {
			"easy": .48,
			"intermediate": .34,
			"advanced": .18
		},
		"lifts": {
			"chair": 1,
			"surface": 2
		},
		"longestRun": 5404,
		"litRuns": 0,
		"site": "https://www.powderking.com/",
		"statusFeed": "none",
		"season": {
			"open": "11-25",
			"close": "04-20"
		},
		"price": {
			"currency": "CAD",
			"adult": 112,
			"season": "unknown",
			"sources": ["https://www.powderking.com/tickets/lift-tickets"],
			"checked": "2026-12-28"
		},
		"passes": [],
		"lidar": 0,
		"part": 5
	},
	{
		"id": "sima",
		"name": "Mount Sima",
		"prov": "YT",
		"town": "Whitehorse",
		"region": "west",
		"lat": 60.6081,
		"lon": -135.05669,
		"baseLat": 60.61216,
		"baseLon": -135.04576,
		"top": 1186,
		"base": 870,
		"runs": 14,
		"levels": {
			"easy": 3,
			"intermediate": 7,
			"advanced": 4
		},
		"mix": {
			"easy": .38,
			"intermediate": .36,
			"advanced": .22,
			"unrated": .03
		},
		"lifts": {
			"chair": 1,
			"surface": 2
		},
		"longestRun": 1885,
		"litRuns": 0,
		"site": "https://www.mountsima.com/",
		"statusFeed": "none",
		"season": {
			"open": "11-25",
			"close": "04-20"
		},
		"price": {
			"currency": "CAD",
			"adult": 79,
			"season": "2026-27",
			"sources": ["https://mountsima.com/lift-tickets/"],
			"checked": "2026-12-28",
			"child": 39
		},
		"passes": [],
		"lidar": 1,
		"part": 5
	},
	{
		"id": "lookoutpass",
		"name": "Lookout Pass",
		"prov": "ID",
		"town": null,
		"region": "northrockies",
		"lat": 47.45097,
		"lon": -115.72035,
		"baseLat": 47.44465,
		"baseLon": -115.70968,
		"top": 1875,
		"base": 1374,
		"runs": 52,
		"levels": {
			"easy": 5,
			"intermediate": 25,
			"advanced": 21,
			"expert": 1
		},
		"mix": {
			"easy": .14,
			"intermediate": .51,
			"advanced": .32,
			"expert": .02,
			"unrated": .01
		},
		"lifts": { "chair": 5 },
		"longestRun": 4321,
		"litRuns": 0,
		"site": "https://skilookout.com/",
		"statusFeed": "none",
		"season": {
			"open": "12-05",
			"close": "04-08"
		},
		"price": {
			"currency": "USD",
			"adult": 78,
			"season": "2026-27",
			"sources": ["https://skilookout.com/lift-tickets/"],
			"checked": "2026-12-28",
			"weekday": 66
		},
		"passes": [],
		"part": 6,
		"cams": "https://skilookout.com/webcams/"
	},
	{
		"id": "silver",
		"name": "Silver",
		"prov": "ID",
		"town": "Kellogg",
		"region": "northrockies",
		"lat": 47.51308,
		"lon": -116.13274,
		"baseLat": 47.54077,
		"baseLon": -116.13342,
		"top": 1903,
		"base": 1272,
		"runs": 79,
		"levels": {
			"easy": 10,
			"intermediate": 32,
			"advanced": 28,
			"expert": 9
		},
		"mix": {
			"easy": .15,
			"intermediate": .43,
			"advanced": .35,
			"expert": .07
		},
		"lifts": {
			"chair": 5,
			"gondola": 1,
			"carpet": 1
		},
		"longestRun": 1805,
		"litRuns": 0,
		"site": "https://www.silvermt.com/",
		"statusFeed": "none",
		"season": {
			"open": "12-05",
			"close": "04-08"
		},
		"price": {
			"currency": "USD",
			"season": "unknown",
			"sources": [],
			"checked": "2026-12-28"
		},
		"passes": ["Indy"],
		"part": 6,
		"cams": "https://silvermt.com/webcams/"
	},
	{
		"id": "spokane",
		"name": "Mt. Spokane",
		"prov": "WA",
		"town": null,
		"region": "cascades",
		"lat": 47.92787,
		"lon": -117.11252,
		"baseLat": 47.92283,
		"baseLon": -117.09648,
		"top": 1783,
		"base": 1181,
		"runs": 66,
		"levels": {
			"easy": 19,
			"intermediate": 20,
			"advanced": 27
		},
		"mix": {
			"easy": .3,
			"intermediate": .33,
			"advanced": .36
		},
		"lifts": {
			"chair": 6,
			"surface": 1,
			"carpet": 1
		},
		"longestRun": 1908,
		"litRuns": 17,
		"site": "https://www.mtspokane.com/",
		"statusFeed": "none",
		"season": {
			"open": "12-20",
			"close": "04-15",
			"set": true
		},
		"price": {
			"currency": "USD",
			"season": "unknown",
			"sources": [],
			"checked": "2026-12-28"
		},
		"passes": [],
		"part": 6,
		"cams": "https://www.mtspokane.com/webcams"
	},
	{
		"id": "tetonpass",
		"name": "Teton Pass",
		"prov": "MT",
		"town": null,
		"region": "northrockies",
		"lat": 47.93074,
		"lon": -112.8121,
		"baseLat": 47.92852,
		"baseLon": -112.80585,
		"top": 2163,
		"base": 1887,
		"runs": 38,
		"levels": {
			"easy": 5,
			"intermediate": 15,
			"advanced": 18
		},
		"mix": {
			"easy": .18,
			"intermediate": .38,
			"advanced": .44
		},
		"lifts": {
			"chair": 1,
			"surface": 1,
			"carpet": 1
		},
		"longestRun": 1081,
		"litRuns": 0,
		"site": "https://www.skitetonmt.com/",
		"statusFeed": "none",
		"season": {
			"open": "12-19",
			"close": "04-08",
			"set": true,
			"days": [
				0,
				5,
				6
			]
		},
		"price": {
			"currency": "USD",
			"season": "unknown",
			"sources": [],
			"checked": "2026-12-28"
		},
		"passes": [],
		"part": 6
	},
	{
		"id": "blacktail",
		"name": "Blacktail Mountain",
		"prov": "MT",
		"town": null,
		"region": "northrockies",
		"lat": 48.02287,
		"lon": -114.37408,
		"baseLat": 48.0266,
		"baseLon": -114.36577,
		"top": 2030,
		"base": 1597,
		"runs": 22,
		"levels": {
			"easy": 6,
			"intermediate": 10,
			"advanced": 6
		},
		"mix": {
			"easy": .24,
			"intermediate": .51,
			"advanced": .25
		},
		"lifts": {
			"chair": 3,
			"surface": 1
		},
		"longestRun": 2020,
		"litRuns": 0,
		"site": "https://blacktailmountain.com/",
		"statusFeed": "none",
		"season": {
			"open": "12-12",
			"close": "04-08",
			"set": true,
			"days": [
				0,
				3,
				4,
				5,
				6
			]
		},
		"price": {
			"currency": "USD",
			"season": "unknown",
			"sources": [],
			"checked": "2026-12-28"
		},
		"passes": [],
		"part": 6,
		"cams": "https://adventure.blacktailmountain.com/mountain-report/#webcam"
	},
	{
		"id": "49north",
		"name": "49° North",
		"prov": "WA",
		"town": null,
		"region": "cascades",
		"lat": 48.29232,
		"lon": -117.56157,
		"baseLat": 48.3023,
		"baseLon": -117.56654,
		"top": 1756,
		"base": 1191,
		"runs": 86,
		"levels": {
			"easy": 19,
			"intermediate": 29,
			"advanced": 34,
			"expert": 4
		},
		"mix": {
			"easy": .28,
			"intermediate": .35,
			"advanced": .34,
			"expert": .03
		},
		"lifts": {
			"chair": 6,
			"surface": 1
		},
		"longestRun": 2255,
		"litRuns": 0,
		"site": "https://www.ski49n.com",
		"statusFeed": "none",
		"season": {
			"open": "12-01",
			"close": "04-15"
		},
		"price": {
			"currency": "USD",
			"season": "unknown",
			"sources": [],
			"checked": "2026-12-28"
		},
		"passes": ["Indy"],
		"part": 6,
		"cams": "https://www.ski49n.com/webcams/"
	},
	{
		"id": "schweitzer",
		"name": "Schweitzer",
		"prov": "ID",
		"town": null,
		"region": "northrockies",
		"lat": 48.378,
		"lon": -116.62085,
		"baseLat": 48.3976,
		"baseLon": -116.60745,
		"top": 1949,
		"base": 1221,
		"runs": 102,
		"levels": {
			"easy": 2,
			"intermediate": 38,
			"advanced": 51,
			"expert": 9,
			"unrated": 2
		},
		"mix": {
			"easy": .02,
			"intermediate": .51,
			"advanced": .4,
			"expert": .06,
			"unrated": .02
		},
		"lifts": {
			"chair": 8,
			"surface": 1,
			"carpet": 1
		},
		"longestRun": 2387,
		"litRuns": 3,
		"site": "https://www.schweitzer.com/",
		"statusFeed": "none",
		"season": {
			"open": "11-27",
			"close": "04-08"
		},
		"price": {
			"currency": "USD",
			"season": "unknown",
			"sources": [],
			"checked": "2026-12-28"
		},
		"passes": ["Ikon"],
		"part": 6,
		"cams": "https://www.schweitzer.com/mountain-info/webcam"
	},
	{
		"id": "whitefish",
		"name": "Whitefish",
		"prov": "MT",
		"town": null,
		"region": "northrockies",
		"lat": 48.49587,
		"lon": -114.34693,
		"baseLat": 48.48093,
		"baseLon": -114.35082,
		"top": 2062,
		"base": 1364,
		"runs": 113,
		"levels": {
			"easy": 19,
			"intermediate": 43,
			"advanced": 43,
			"expert": 8
		},
		"mix": {
			"easy": .2,
			"intermediate": .52,
			"advanced": .24,
			"expert": .04
		},
		"lifts": {
			"chair": 12,
			"surface": 2,
			"carpet": 2
		},
		"longestRun": 4617,
		"litRuns": 9,
		"site": "https://skiwhitefish.com",
		"statusFeed": "none",
		"season": {
			"open": "12-04",
			"close": "04-04"
		},
		"price": {
			"currency": "USD",
			"season": "unknown",
			"sources": [],
			"checked": "2026-12-28"
		},
		"passes": [],
		"part": 6,
		"cams": "https://skiwhitefish.com/webcams/"
	},
	{
		"id": "turner",
		"name": "Turner Mountain",
		"prov": "MT",
		"town": null,
		"region": "northrockies",
		"lat": 48.60612,
		"lon": -115.64337,
		"baseLat": 48.60539,
		"baseLon": -115.63034,
		"top": 1813,
		"base": 1173,
		"runs": 25,
		"levels": {
			"easy": 2,
			"intermediate": 12,
			"advanced": 11
		},
		"mix": {
			"easy": .28,
			"intermediate": .41,
			"advanced": .29,
			"unrated": .02
		},
		"lifts": { "chair": 1 },
		"longestRun": 2225,
		"litRuns": 0,
		"site": "https://www.skiturner.com/",
		"statusFeed": "none",
		"season": {
			"open": "12-28",
			"close": "04-08",
			"set": true,
			"days": [
				0,
				5,
				6
			]
		},
		"price": {
			"currency": "USD",
			"season": "unknown",
			"sources": [],
			"checked": "2026-12-28"
		},
		"passes": [],
		"part": 6,
		"cams": "https://www.skiturner.com/cameras.html"
	},
	{
		"id": "red",
		"name": "RED Mountain",
		"prov": "BC",
		"town": "Rossland",
		"region": "west",
		"lat": 49.10543,
		"lon": -117.84193,
		"baseLat": 49.1018,
		"baseLon": -117.81883,
		"top": 2026,
		"base": 1159,
		"runs": 103,
		"levels": {
			"easy": 20,
			"intermediate": 33,
			"advanced": 27,
			"expert": 22,
			"unrated": 1
		},
		"mix": {
			"easy": .31,
			"intermediate": .35,
			"advanced": .21,
			"expert": .13
		},
		"lifts": {
			"chair": 6,
			"surface": 1,
			"carpet": 1
		},
		"longestRun": 4333,
		"litRuns": 0,
		"site": "https://www.redresort.com/",
		"statusFeed": "summary",
		"season": {
			"open": "12-14",
			"close": "04-20",
			"set": true
		},
		"price": {
			"currency": "CAD",
			"adult": 209,
			"season": "unknown",
			"sources": ["https://www.redresort.com/day-tickets/"],
			"checked": "2026-12-28"
		},
		"passes": ["Ikon"],
		"lidar": 0,
		"part": 6,
		"cams": "https://www.redresort.com/report/#rr-cams"
	},
	{
		"id": "castle",
		"name": "Castle Mountain",
		"prov": "AB",
		"town": "Pincher Creek",
		"region": "west",
		"lat": 49.30886,
		"lon": -114.42895,
		"baseLat": 49.31918,
		"baseLon": -114.41531,
		"top": 2259,
		"base": 1409,
		"runs": 154,
		"levels": {
			"easy": 21,
			"intermediate": 33,
			"advanced": 76,
			"expert": 13,
			"unrated": 11
		},
		"mix": {
			"easy": .26,
			"intermediate": .19,
			"advanced": .4,
			"expert": .09,
			"unrated": .06
		},
		"lifts": {
			"chair": 5,
			"surface": 1
		},
		"longestRun": 2487,
		"litRuns": 0,
		"site": "https://www.skicastle.ca",
		"statusFeed": "summary",
		"season": {
			"open": "11-25",
			"close": "04-20"
		},
		"price": {
			"currency": "CAD",
			"adult": 172.95,
			"season": "unknown",
			"sources": ["https://www.skicastle.ca/tickets/"],
			"checked": "2026-12-28",
			"child": 72.95
		},
		"passes": ["Indy"],
		"lidar": .83,
		"part": 6,
		"cams": "https://www.skicastle.ca/webcams/"
	},
	{
		"id": "whitewater",
		"name": "Whitewater",
		"prov": "BC",
		"town": "Nelson",
		"region": "west",
		"lat": 49.44212,
		"lon": -117.15513,
		"baseLat": 49.44071,
		"baseLon": -117.18259,
		"top": 2060,
		"base": 1395,
		"runs": 95,
		"levels": {
			"easy": 10,
			"intermediate": 28,
			"advanced": 48,
			"expert": 9
		},
		"mix": {
			"easy": .11,
			"intermediate": .44,
			"advanced": .38,
			"expert": .05,
			"unrated": .02
		},
		"lifts": {
			"chair": 4,
			"surface": 1
		},
		"longestRun": 3245,
		"litRuns": 0,
		"site": "https://www.skiwhitewater.com/",
		"statusFeed": "none",
		"season": {
			"open": "11-25",
			"close": "04-20"
		},
		"price": {
			"currency": "CAD",
			"adult": 159,
			"season": "2026-27",
			"sources": ["https://whitewatermountainresort.com/tickets-passes/lift-tickets/"],
			"checked": "2026-12-27",
			"youth": 119,
			"child": 80,
			"senior": 143
		},
		"passes": [],
		"lidar": .22,
		"statusNote": "This hill's terms ask apps not to reuse its report, so we link to it instead.",
		"part": 6,
		"cams": "https://whitewatermountainresort.com/webcams"
	},
	{
		"id": "fernie",
		"name": "Fernie Alpine Resort",
		"prov": "BC",
		"town": "Fernie",
		"region": "west",
		"lat": 49.45703,
		"lon": -115.10618,
		"baseLat": 49.46516,
		"baseLon": -115.08698,
		"top": 2097,
		"base": 1059,
		"runs": 138,
		"levels": {
			"easy": 18,
			"intermediate": 47,
			"advanced": 45,
			"expert": 27,
			"unrated": 1
		},
		"mix": {
			"easy": .2,
			"intermediate": .43,
			"advanced": .26,
			"expert": .1,
			"unrated": .01
		},
		"lifts": {
			"chair": 7,
			"surface": 2,
			"carpet": 1
		},
		"longestRun": 4780,
		"litRuns": 0,
		"site": "https://www.skifernie.com",
		"statusFeed": "runs",
		"season": {
			"open": "12-14",
			"close": "04-20"
		},
		"price": {
			"currency": "CAD",
			"season": "unknown",
			"sources": [],
			"checked": "2026-12-28"
		},
		"passes": ["Epic"],
		"lidar": .91,
		"part": 7,
		"cams": "https://skifernie.com/conditions/mountain-cam/"
	},
	{
		"id": "kimberley",
		"name": "Kimberley Alpine Resort",
		"prov": "BC",
		"town": "Kimberley",
		"region": "west",
		"lat": 49.68817,
		"lon": -116.02927,
		"baseLat": 49.68872,
		"baseLon": -116.00549,
		"top": 1905,
		"base": 1234,
		"runs": 65,
		"levels": {
			"easy": 11,
			"intermediate": 21,
			"advanced": 33
		},
		"mix": {
			"easy": .31,
			"intermediate": .36,
			"advanced": .33
		},
		"lifts": {
			"chair": 3,
			"surface": 1,
			"carpet": 1
		},
		"longestRun": 5625,
		"litRuns": 0,
		"site": "https://www.skikimberley.com",
		"statusFeed": "runs",
		"season": {
			"open": "11-25",
			"close": "04-20"
		},
		"price": {
			"currency": "CAD",
			"season": "unknown",
			"sources": [],
			"checked": "2026-12-28"
		},
		"passes": ["Epic"],
		"lidar": .24,
		"part": 7,
		"cams": "https://skikimberley.com/conditions/mountain-cam/"
	},
	{
		"id": "fairmonthotsprings",
		"name": "Fairmont Hot Springs",
		"prov": "BC",
		"town": null,
		"region": "west",
		"lat": 50.33601,
		"lon": -115.82708,
		"baseLat": 50.33777,
		"baseLon": -115.82723,
		"top": 1473,
		"base": 1219,
		"runs": 13,
		"levels": {
			"easy": 3,
			"intermediate": 6,
			"advanced": 4
		},
		"mix": {
			"easy": .32,
			"intermediate": .51,
			"advanced": .17
		},
		"lifts": {
			"chair": 1,
			"surface": 1,
			"carpet": 1
		},
		"longestRun": 2225,
		"litRuns": 1,
		"site": "https://www.fairmonthotsprings.com",
		"statusFeed": "none",
		"season": {
			"open": "12-10",
			"close": "04-01"
		},
		"price": {
			"currency": "CAD",
			"adult": 82,
			"season": "2026-27",
			"sources": ["https://www.fairmonthotsprings.com/fairmont-hot-springs-ski-area"],
			"checked": "2026-12-28",
			"weekday": 72,
			"child": 53
		},
		"passes": ["Indy"],
		"lidar": .18,
		"part": 7
	},
	{
		"id": "panorama",
		"name": "Panorama",
		"prov": "BC",
		"town": "Invermere",
		"region": "west",
		"lat": 50.44275,
		"lon": -116.21322,
		"baseLat": 50.45869,
		"baseLon": -116.23993,
		"top": 2368,
		"base": 1152,
		"runs": 143,
		"levels": {
			"easy": 16,
			"intermediate": 51,
			"advanced": 32,
			"expert": 42,
			"unrated": 2
		},
		"mix": {
			"easy": .08,
			"intermediate": .45,
			"advanced": .22,
			"expert": .23,
			"unrated": .01
		},
		"lifts": {
			"chair": 6,
			"gondola": 1,
			"surface": 1,
			"carpet": 2
		},
		"longestRun": 3338,
		"litRuns": 0,
		"site": "https://www.panoramaresort.com",
		"statusFeed": "runs",
		"season": {
			"open": "12-04",
			"close": "04-11"
		},
		"price": {
			"currency": "CAD",
			"adult": 189,
			"season": "2026-27",
			"sources": ["https://www.panoramaresort.com/planning/tickets-and-passes/lift-tickets"],
			"checked": "2026-12-28"
		},
		"passes": ["Ikon", "Mountain Collective"],
		"lidar": .34,
		"part": 7,
		"cams": "https://www.panoramaresort.com/panorama-today/mountain-webcams/"
	},
	{
		"id": "nakiska",
		"name": "Nakiska",
		"prov": "AB",
		"town": "Kananaskis",
		"region": "west",
		"lat": 50.94842,
		"lon": -115.16952,
		"baseLat": 50.94397,
		"baseLon": -115.15185,
		"top": 2272,
		"base": 1500,
		"runs": 51,
		"levels": {
			"easy": 9,
			"intermediate": 27,
			"advanced": 11,
			"expert": 4
		},
		"mix": {
			"easy": .18,
			"intermediate": .5,
			"advanced": .26,
			"expert": .05
		},
		"lifts": {
			"chair": 4,
			"surface": 1,
			"carpet": 2
		},
		"longestRun": 2655,
		"litRuns": 0,
		"site": "https://www.skinakiska.com",
		"statusFeed": "runs",
		"season": {
			"open": "11-28",
			"close": "04-18"
		},
		"price": {
			"currency": "CAD",
			"season": "unknown",
			"sources": [],
			"checked": "2026-12-28"
		},
		"passes": ["Epic"],
		"lidar": 0,
		"part": 7,
		"cams": "https://skinakiska.com/conditions/mountain-cam/"
	},
	{
		"id": "sunshine",
		"name": "Banff Sunshine",
		"prov": "AB",
		"town": "Banff",
		"region": "west",
		"lat": 51.09171,
		"lon": -115.76911,
		"baseLat": 51.11498,
		"baseLon": -115.7636,
		"top": 2680,
		"base": 1667,
		"runs": 166,
		"levels": {
			"easy": 27,
			"intermediate": 33,
			"advanced": 64,
			"expert": 42
		},
		"mix": {
			"easy": .26,
			"intermediate": .24,
			"advanced": .34,
			"expert": .16
		},
		"lifts": {
			"chair": 9,
			"gondola": 3,
			"carpet": 1
		},
		"longestRun": 3766,
		"litRuns": 0,
		"site": "https://www.skibanff.com",
		"statusFeed": "runs",
		"season": {
			"open": "11-07",
			"close": "04-20"
		},
		"price": {
			"currency": "CAD",
			"adult": 185,
			"season": "2026-27",
			"sources": ["https://www.skibanff.com/tickets-passes/lift-tickets/lift-tickets"],
			"checked": "2026-12-28"
		},
		"passes": ["Ikon", "Mountain Collective"],
		"lidar": 0,
		"part": 7,
		"cams": "https://www.skibanff.com/webcams"
	},
	{
		"id": "norquay",
		"name": "Mt Norquay",
		"prov": "AB",
		"town": "Banff",
		"region": "west",
		"lat": 51.20116,
		"lon": -115.60373,
		"baseLat": 51.20221,
		"baseLon": -115.60106,
		"top": 2097,
		"base": 1625,
		"runs": 76,
		"levels": {
			"easy": 24,
			"intermediate": 17,
			"advanced": 35
		},
		"mix": {
			"easy": .37,
			"intermediate": .28,
			"advanced": .35
		},
		"lifts": {
			"chair": 4,
			"carpet": 3
		},
		"longestRun": 1841,
		"litRuns": 3,
		"site": "https://www.banffnorquay.com/",
		"statusFeed": "none",
		"season": {
			"open": "11-06",
			"close": "04-18"
		},
		"price": {
			"currency": "CAD",
			"season": "unknown",
			"sources": [],
			"checked": "2026-12-28"
		},
		"passes": ["Ikon"],
		"lidar": 0,
		"statusNote": "This hill's terms ask apps not to reuse its report, so we link to it instead.",
		"part": 7,
		"cams": "https://banffnorquay.com/webcam/"
	},
	{
		"id": "kickinghorse",
		"name": "Kicking Horse",
		"prov": "BC",
		"town": "Golden",
		"region": "west",
		"lat": 51.28494,
		"lon": -117.0716,
		"baseLat": 51.29743,
		"baseLon": -117.04724,
		"top": 2423,
		"base": 1262,
		"runs": 58,
		"levels": {
			"easy": 7,
			"intermediate": 14,
			"advanced": 26,
			"expert": 11
		},
		"mix": {
			"easy": .32,
			"intermediate": .3,
			"advanced": .33,
			"expert": .04
		},
		"lifts": {
			"chair": 3,
			"gondola": 1,
			"carpet": 1
		},
		"longestRun": 7143,
		"litRuns": 0,
		"site": "https://kickinghorseresort.com/",
		"statusFeed": "runs",
		"season": {
			"open": "11-25",
			"close": "04-20"
		},
		"price": {
			"currency": "CAD",
			"season": "unknown",
			"sources": [],
			"checked": "2026-12-28"
		},
		"passes": ["Epic"],
		"lidar": .84,
		"part": 7,
		"cams": "https://kickinghorseresort.com/conditions/mountain-cam/"
	},
	{
		"id": "lakelouise",
		"name": "Lake Louise",
		"prov": "AB",
		"town": "Lake Louise",
		"region": "west",
		"lat": 51.45554,
		"lon": -116.13254,
		"baseLat": 51.44156,
		"baseLon": -116.16081,
		"top": 2640,
		"base": 1650,
		"runs": 161,
		"levels": {
			"easy": 21,
			"intermediate": 30,
			"advanced": 75,
			"expert": 33,
			"unrated": 2
		},
		"mix": {
			"easy": .29,
			"intermediate": .22,
			"advanced": .39,
			"expert": .1
		},
		"lifts": {
			"chair": 9,
			"gondola": 1,
			"carpet": 3
		},
		"longestRun": 4087,
		"litRuns": 0,
		"site": "https://www.skilouise.com/",
		"statusFeed": "summary",
		"season": {
			"open": "11-06",
			"close": "05-02"
		},
		"price": {
			"currency": "CAD",
			"adult": 185,
			"season": "2026-27",
			"sources": ["https://www.skilouise.com/tickets-passes/winter-tickets/single-day-lift-tickets/"],
			"checked": "2026-12-28",
			"child": 71
		},
		"passes": ["Ikon", "Mountain Collective"],
		"lidar": 0,
		"part": 7,
		"cams": "https://www.skilouise.com/mountain-cam/"
	},
	{
		"id": "canyonreddeer",
		"name": "Canyon",
		"prov": "AB",
		"town": null,
		"region": "west",
		"lat": 52.30531,
		"lon": -113.68726,
		"baseLat": 52.30198,
		"baseLon": -113.6821,
		"top": 968,
		"base": 816,
		"runs": 27,
		"levels": {
			"easy": 8,
			"intermediate": 10,
			"advanced": 8,
			"expert": 1
		},
		"mix": {
			"easy": .27,
			"intermediate": .45,
			"advanced": .26,
			"expert": .01
		},
		"lifts": {
			"chair": 2,
			"surface": 2,
			"carpet": 2
		},
		"longestRun": 819,
		"litRuns": 0,
		"site": "https://canyonski.ca/",
		"statusFeed": "none",
		"season": {
			"open": "12-10",
			"close": "04-01"
		},
		"price": {
			"currency": "CAD",
			"adult": 75,
			"season": "2026-27",
			"sources": ["https://canyonski.ca/tickets-passes/"],
			"checked": "2026-12-28",
			"weekday": 65,
			"child": 64
		},
		"passes": [],
		"lidar": 1,
		"part": 7,
		"cams": "https://canyonski.ca/about-the-resort/hours-condtions/"
	},
	{
		"id": "miseryhill",
		"name": "Misery Mountain",
		"prov": "AB",
		"town": "Peace River",
		"region": "west",
		"lat": 56.22315,
		"lon": -117.30877,
		"baseLat": 56.2261,
		"baseLon": -117.30211,
		"top": 509,
		"base": 339,
		"runs": 30,
		"levels": {
			"easy": 8,
			"intermediate": 12,
			"advanced": 8,
			"expert": 1,
			"unrated": 1
		},
		"mix": {
			"easy": .31,
			"intermediate": .42,
			"advanced": .14,
			"expert": .11,
			"unrated": .03
		},
		"lifts": {
			"chair": 1,
			"surface": 2
		},
		"longestRun": 1006,
		"litRuns": 0,
		"site": "https://miserymountain.ca/",
		"statusFeed": "none",
		"season": {
			"open": "12-10",
			"close": "04-01"
		},
		"price": {
			"currency": "CAD",
			"adult": 40,
			"season": "unknown",
			"sources": ["https://miserymountain.ca/rates"],
			"checked": "2026-12-28",
			"child": 26
		},
		"passes": [],
		"lidar": 1,
		"part": 7
	},
	{
		"id": "vistaridge",
		"name": "Vista Ridge",
		"prov": "AB",
		"town": null,
		"region": "west",
		"lat": 56.66447,
		"lon": -111.13479,
		"baseLat": 56.66728,
		"baseLon": -111.132,
		"top": 378,
		"base": 255,
		"runs": 11,
		"levels": {
			"easy": 5,
			"intermediate": 4,
			"advanced": 2
		},
		"mix": {
			"easy": .4,
			"intermediate": .41,
			"advanced": .18
		},
		"lifts": {
			"chair": 2,
			"carpet": 3
		},
		"longestRun": 917,
		"litRuns": 0,
		"site": "https://www.vistaridge.ab.ca/",
		"statusFeed": "none",
		"season": {
			"open": "12-10",
			"close": "04-01"
		},
		"price": {
			"currency": "CAD",
			"season": "unknown",
			"sources": [],
			"checked": "2026-12-28"
		},
		"passes": [],
		"lidar": 1,
		"part": 7
	},
	{
		"id": "lemmonvalley",
		"name": "Mount Lemmon Ski Valley",
		"prov": "AZ",
		"town": "Summerhaven",
		"region": "rockies",
		"lat": 32.44493,
		"lon": -110.78301,
		"baseLat": 32.44746,
		"baseLon": -110.77887,
		"top": 2751,
		"base": 2518,
		"runs": 21,
		"levels": {
			"easy": 5,
			"intermediate": 9,
			"advanced": 7
		},
		"mix": {
			"easy": .36,
			"intermediate": .4,
			"advanced": .25
		},
		"lifts": {
			"chair": 2,
			"surface": 1
		},
		"longestRun": 1074,
		"litRuns": 0,
		"site": "https://www.skithelemmon.com/",
		"statusFeed": "none",
		"season": {
			"open": "12-23",
			"close": "04-10",
			"set": true,
			"days": [
				0,
				1,
				4,
				5,
				6
			]
		},
		"price": {
			"currency": "USD",
			"adult": 73,
			"season": "unknown",
			"sources": ["https://www.skithelemmon.com/new-page-1"],
			"checked": "2026-12-28",
			"child": 43
		},
		"passes": [],
		"part": 8
	},
	{
		"id": "sunrisepark",
		"name": "Sunrise Park",
		"prov": "AZ",
		"town": null,
		"region": "rockies",
		"lat": 33.95639,
		"lon": -109.56777,
		"baseLat": 33.9729,
		"baseLon": -109.56393,
		"top": 3321,
		"base": 2852,
		"runs": 49,
		"levels": {
			"easy": 22,
			"intermediate": 14,
			"advanced": 11,
			"expert": 2
		},
		"mix": {
			"easy": .52,
			"intermediate": .27,
			"advanced": .19,
			"expert": .02
		},
		"lifts": {
			"chair": 6,
			"surface": 1
		},
		"longestRun": 3073,
		"litRuns": 0,
		"site": "https://sunrise.ski/",
		"statusFeed": "none",
		"season": {
			"open": "12-05",
			"close": "04-10",
			"set": true
		},
		"price": {
			"currency": "USD",
			"season": "unknown",
			"sources": [],
			"checked": "2026-12-28"
		},
		"passes": [],
		"part": 8,
		"cams": "https://sunrise.ski/winter/trails-and-camera/"
	},
	{
		"id": "sandiapeak",
		"name": "Sandia Peak",
		"prov": "NM",
		"town": null,
		"region": "rockies",
		"lat": 35.19922,
		"lon": -106.44561,
		"baseLat": 35.19068,
		"baseLon": -106.47934,
		"top": 3133,
		"base": 2649,
		"runs": 64,
		"levels": {
			"easy": 28,
			"intermediate": 23,
			"advanced": 13
		},
		"mix": {
			"easy": .39,
			"intermediate": .51,
			"advanced": .1
		},
		"lifts": {
			"chair": 3,
			"gondola": 2,
			"surface": 1
		},
		"longestRun": 1777,
		"litRuns": 0,
		"site": "https://www.sandia.ski/",
		"statusFeed": "none",
		"season": {
			"open": "12-06",
			"close": "04-10"
		},
		"price": {
			"currency": "USD",
			"season": "unknown",
			"sources": [],
			"checked": "2026-12-28"
		},
		"passes": [],
		"part": 8
	},
	{
		"id": "pajarito",
		"name": "Pajarito Mountain",
		"prov": "NM",
		"town": null,
		"region": "rockies",
		"lat": 35.8922,
		"lon": -106.39043,
		"baseLat": 35.89462,
		"baseLon": -106.39008,
		"top": 3179,
		"base": 2736,
		"runs": 44,
		"levels": {
			"easy": 12,
			"intermediate": 20,
			"advanced": 7,
			"expert": 5
		},
		"mix": {
			"easy": .3,
			"intermediate": .38,
			"advanced": .14,
			"expert": .12,
			"unrated": .07
		},
		"lifts": {
			"chair": 5,
			"carpet": 1
		},
		"longestRun": 1944,
		"litRuns": 0,
		"site": "https://www.pajarito.ski/",
		"statusFeed": "none",
		"season": {
			"open": "11-27",
			"close": "04-10"
		},
		"price": {
			"currency": "USD",
			"season": "unknown",
			"sources": [],
			"checked": "2026-12-28"
		},
		"passes": [],
		"part": 8,
		"cams": "https://www.pajarito.ski/weather-conditions-webcams/webcams/"
	},
	{
		"id": "wolfcreek",
		"name": "Wolf Creek",
		"prov": "CO",
		"town": null,
		"region": "rockies",
		"lat": 37.46421,
		"lon": -106.78592,
		"baseLat": 37.47287,
		"baseLon": -106.79376,
		"top": 3585,
		"base": 3129,
		"runs": 174,
		"levels": {
			"easy": 20,
			"intermediate": 43,
			"advanced": 58,
			"expert": 53
		},
		"mix": {
			"easy": .17,
			"intermediate": .47,
			"advanced": .22,
			"expert": .14
		},
		"lifts": {
			"chair": 8,
			"surface": 1,
			"carpet": 1
		},
		"longestRun": 2298,
		"litRuns": 0,
		"site": "https://wolfcreekski.com/",
		"statusFeed": "none",
		"season": {
			"open": "11-27",
			"close": "04-10"
		},
		"price": {
			"currency": "USD",
			"adult": 96,
			"season": "2026-27",
			"sources": ["https://wolfcreekski.com/"],
			"checked": "2026-12-28"
		},
		"passes": [],
		"part": 8
	},
	{
		"id": "purgatory",
		"name": "Purgatory",
		"prov": "CO",
		"town": null,
		"region": "rockies",
		"lat": 37.62325,
		"lon": -107.83607,
		"baseLat": 37.62929,
		"baseLon": -107.81477,
		"top": 3290,
		"base": 2697,
		"runs": 103,
		"levels": {
			"easy": 17,
			"intermediate": 39,
			"advanced": 34,
			"expert": 13
		},
		"mix": {
			"easy": .2,
			"intermediate": .43,
			"advanced": .26,
			"expert": .09,
			"unrated": .01
		},
		"lifts": {
			"chair": 10,
			"carpet": 2
		},
		"longestRun": 2806,
		"litRuns": 0,
		"site": "https://www.purgatory.ski/",
		"statusFeed": "none",
		"season": {
			"open": "11-20",
			"close": "04-10"
		},
		"price": {
			"currency": "USD",
			"season": "unknown",
			"sources": [],
			"checked": "2026-12-28"
		},
		"passes": [],
		"part": 8,
		"cams": "https://www.purgatory.ski/mountain/weather-conditions-webcams/webcams/"
	},
	{
		"id": "silverton",
		"name": "Silverton Mountain",
		"prov": "CO",
		"town": null,
		"region": "rockies",
		"lat": 37.87434,
		"lon": -107.65785,
		"baseLat": 37.88425,
		"baseLon": -107.66592,
		"top": 3680,
		"base": 3143,
		"runs": 45,
		"levels": {
			"easy": 1,
			"intermediate": 1,
			"advanced": 5,
			"expert": 37,
			"unrated": 1
		},
		"mix": {
			"easy": .05,
			"intermediate": .07,
			"advanced": .14,
			"expert": .7,
			"unrated": .04
		},
		"lifts": { "chair": 1 },
		"longestRun": 2392,
		"litRuns": 0,
		"site": "https://www.silvertonmountain.com/page/home",
		"statusFeed": "none",
		"season": {
			"open": "12-31",
			"close": "04-11",
			"set": true,
			"days": [
				0,
				4,
				5,
				6
			]
		},
		"price": {
			"currency": "USD",
			"adult": 199,
			"season": "2026-27",
			"sources": ["https://silvertonmountain.com/event/opening-day-2026/"],
			"checked": "2026-12-28"
		},
		"passes": [],
		"part": 8
	},
	{
		"id": "telluride",
		"name": "Telluride",
		"prov": "CO",
		"town": "Mountain Village",
		"region": "rockies",
		"lat": 37.91175,
		"lon": -107.83918,
		"baseLat": 37.93665,
		"baseLon": -107.84549,
		"top": 3811,
		"base": 2662,
		"runs": 140,
		"levels": {
			"easy": 18,
			"intermediate": 40,
			"advanced": 27,
			"expert": 54,
			"unrated": 1
		},
		"mix": {
			"easy": .23,
			"intermediate": .37,
			"advanced": .18,
			"expert": .23
		},
		"lifts": {
			"chair": 11,
			"gondola": 5,
			"surface": 2,
			"carpet": 2
		},
		"longestRun": 4760,
		"litRuns": 0,
		"site": "https://tellurideskiresort.com",
		"statusFeed": "none",
		"season": {
			"open": "12-05",
			"close": "04-04"
		},
		"price": {
			"currency": "USD",
			"season": "unknown",
			"sources": [],
			"checked": "2026-12-28"
		},
		"passes": ["Epic"],
		"part": 8,
		"cams": "https://tellurideskiresort.com/webcams/"
	},
	{
		"id": "monarch",
		"name": "Monarch Mountain",
		"prov": "CO",
		"town": null,
		"region": "rockies",
		"lat": 38.51397,
		"lon": -106.34268,
		"baseLat": 38.51098,
		"baseLon": -106.33214,
		"top": 3598,
		"base": 3259,
		"runs": 77,
		"levels": {
			"easy": 14,
			"intermediate": 26,
			"advanced": 30,
			"expert": 7
		},
		"mix": {
			"easy": .2,
			"intermediate": .44,
			"advanced": .36
		},
		"lifts": {
			"chair": 6,
			"carpet": 1
		},
		"longestRun": 1291,
		"litRuns": 0,
		"site": "https://skimonarch.com/",
		"statusFeed": "none",
		"season": {
			"open": "11-27",
			"close": "04-10"
		},
		"price": {
			"currency": "USD",
			"adult": 119,
			"season": "unknown",
			"sources": ["https://skimonarch.com/tickets/"],
			"checked": "2026-12-28",
			"child": 109
		},
		"passes": [],
		"part": 8,
		"cams": "https://skimonarch.com/conditions/cams/"
	},
	{
		"id": "crestedbutte",
		"name": "Crested Butte",
		"prov": "CO",
		"town": "Mount Crested Butte",
		"region": "rockies",
		"lat": 38.8967,
		"lon": -106.94365,
		"baseLat": 38.89722,
		"baseLon": -106.9657,
		"top": 3619,
		"base": 2782,
		"runs": 251,
		"levels": {
			"easy": 21,
			"intermediate": 48,
			"advanced": 39,
			"expert": 143
		},
		"mix": {
			"easy": .23,
			"intermediate": .39,
			"advanced": .17,
			"expert": .21
		},
		"lifts": {
			"chair": 10,
			"surface": 2,
			"carpet": 3
		},
		"longestRun": 2039,
		"litRuns": 0,
		"site": "https://www.skicb.com/",
		"statusFeed": "none",
		"season": {
			"open": "11-25",
			"close": "04-10"
		},
		"price": {
			"currency": "USD",
			"season": "unknown",
			"sources": [],
			"checked": "2026-12-28"
		},
		"passes": ["Epic"],
		"part": 8
	},
	{
		"id": "powderhorn",
		"name": "Powderhorn",
		"prov": "CO",
		"town": null,
		"region": "rockies",
		"lat": 39.06118,
		"lon": -108.15404,
		"baseLat": 39.06917,
		"baseLon": -108.14998,
		"top": 2997,
		"base": 2493,
		"runs": 48,
		"levels": {
			"easy": 10,
			"intermediate": 13,
			"advanced": 23,
			"expert": 2
		},
		"mix": {
			"easy": .2,
			"intermediate": .36,
			"advanced": .4,
			"expert": .04
		},
		"lifts": {
			"chair": 3,
			"carpet": 2
		},
		"longestRun": 3235,
		"litRuns": 0,
		"site": "https://www.powderhorn.com/",
		"statusFeed": "none",
		"season": {
			"open": "11-27",
			"close": "04-10"
		},
		"price": {
			"currency": "USD",
			"adult": 129,
			"season": "2026-27",
			"sources": ["https://www.powderhorn.com/tickets27/"],
			"checked": "2026-12-28",
			"child": 79
		},
		"passes": ["Indy"],
		"part": 8,
		"cams": "https://www.powderhorn.com/webcams/"
	},
	{
		"id": "aspenhighlands",
		"name": "Aspen Highlands",
		"prov": "CO",
		"town": "Aspen",
		"region": "rockies",
		"lat": 39.15806,
		"lon": -106.86269,
		"baseLat": 39.18103,
		"baseLon": -106.856,
		"top": 3529,
		"base": 2466,
		"runs": 110,
		"levels": {
			"intermediate": 33,
			"advanced": 23,
			"expert": 54
		},
		"mix": {
			"intermediate": .41,
			"advanced": .17,
			"expert": .42
		},
		"lifts": { "chair": 6 },
		"longestRun": 1763,
		"litRuns": 0,
		"site": "https://www.aspensnowmass.com/four-mountains/aspen-highlands",
		"statusFeed": "none",
		"season": {
			"open": "11-27",
			"close": "04-10"
		},
		"price": {
			"currency": "USD",
			"season": "unknown",
			"sources": [],
			"checked": "2026-12-28"
		},
		"passes": ["Ikon", "Mountain Collective"],
		"part": 9
	},
	{
		"id": "aspen",
		"name": "Aspen Mountain",
		"prov": "CO",
		"town": "Aspen",
		"region": "rockies",
		"lat": 39.16534,
		"lon": -106.81913,
		"baseLat": 39.18641,
		"baseLon": -106.81821,
		"top": 3432,
		"base": 2423,
		"runs": 146,
		"levels": {
			"intermediate": 49,
			"advanced": 32,
			"expert": 64,
			"unrated": 1
		},
		"mix": {
			"intermediate": .48,
			"advanced": .21,
			"expert": .31
		},
		"lifts": {
			"chair": 5,
			"gondola": 1
		},
		"longestRun": 3505,
		"litRuns": 0,
		"site": "https://www.aspensnowmass.com/four-mountains/aspen-mountain",
		"statusFeed": "none",
		"season": {
			"open": "11-27",
			"close": "04-10"
		},
		"price": {
			"currency": "USD",
			"season": "unknown",
			"sources": [],
			"checked": "2026-12-28"
		},
		"passes": ["Ikon", "Mountain Collective"],
		"part": 9
	},
	{
		"id": "aspensnowmass",
		"name": "Aspen Snowmass",
		"prov": "CO",
		"town": "Snowmass Village",
		"region": "rockies",
		"lat": 39.18644,
		"lon": -106.95021,
		"baseLat": 39.20834,
		"baseLon": -106.94992,
		"top": 3815,
		"base": 2473,
		"runs": 130,
		"levels": {
			"easy": 10,
			"intermediate": 55,
			"advanced": 27,
			"expert": 38
		},
		"mix": {
			"easy": .06,
			"intermediate": .55,
			"advanced": .2,
			"expert": .19
		},
		"lifts": {
			"chair": 12,
			"gondola": 3,
			"surface": 4
		},
		"longestRun": 3800,
		"litRuns": 0,
		"site": "https://www.aspensnowmass.com/four-mountains/snowmass",
		"statusFeed": "none",
		"season": {
			"open": "11-27",
			"close": "04-10"
		},
		"price": {
			"currency": "USD",
			"season": "unknown",
			"sources": [],
			"checked": "2026-12-28"
		},
		"passes": ["Ikon", "Mountain Collective"],
		"part": 9
	},
	{
		"id": "buttermilk",
		"name": "Buttermilk",
		"prov": "CO",
		"town": "Aspen",
		"region": "rockies",
		"lat": 39.19262,
		"lon": -106.86999,
		"baseLat": 39.20597,
		"baseLon": -106.86041,
		"top": 3007,
		"base": 2401,
		"runs": 44,
		"levels": {
			"easy": 12,
			"intermediate": 17,
			"advanced": 15
		},
		"mix": {
			"easy": .35,
			"intermediate": .37,
			"advanced": .29
		},
		"lifts": {
			"chair": 4,
			"surface": 2,
			"carpet": 1
		},
		"longestRun": 4858,
		"litRuns": 0,
		"site": "https://www.aspensnowmass.com/four-mountains/buttermilk",
		"statusFeed": "none",
		"season": {
			"open": "11-27",
			"close": "04-10"
		},
		"price": {
			"currency": "USD",
			"season": "unknown",
			"sources": [],
			"checked": "2026-12-28"
		},
		"passes": ["Ikon", "Mountain Collective"],
		"part": 9
	},
	{
		"id": "cooper",
		"name": "Cooper",
		"prov": "CO",
		"town": null,
		"region": "rockies",
		"lat": 39.35438,
		"lon": -106.28879,
		"baseLat": 39.35964,
		"baseLon": -106.30163,
		"top": 3579,
		"base": 3226,
		"runs": 62,
		"levels": {
			"easy": 12,
			"intermediate": 17,
			"advanced": 18,
			"expert": 15
		},
		"mix": {
			"easy": .24,
			"intermediate": .33,
			"advanced": .29,
			"expert": .13
		},
		"lifts": {
			"chair": 2,
			"surface": 2,
			"carpet": 1
		},
		"longestRun": 1776,
		"litRuns": 0,
		"site": "https://www.skicooper.com/",
		"statusFeed": "none",
		"season": {
			"open": "11-27",
			"close": "04-10"
		},
		"price": {
			"currency": "USD",
			"adult": 99,
			"season": "2026-27",
			"sources": ["https://www.skicooper.com/cooper-day-pass/"],
			"checked": "2026-12-28",
			"weekday": 49,
			"child": 35
		},
		"passes": [],
		"part": 9,
		"cams": "https://www.skicooper.com/weather-webcams/"
	},
	{
		"id": "sunlight",
		"name": "Sunlight",
		"prov": "CO",
		"town": null,
		"region": "rockies",
		"lat": 39.39162,
		"lon": -107.33938,
		"baseLat": 39.40041,
		"baseLon": -107.33947,
		"top": 3002,
		"base": 2480,
		"runs": 74,
		"levels": {
			"easy": 11,
			"intermediate": 23,
			"advanced": 15,
			"expert": 25
		},
		"mix": {
			"easy": .28,
			"intermediate": .37,
			"advanced": .21,
			"expert": .13
		},
		"lifts": { "chair": 3 },
		"longestRun": 3340,
		"litRuns": 0,
		"site": "https://sunlightmtn.com/",
		"statusFeed": "none",
		"season": {
			"open": "12-11",
			"close": "04-10",
			"set": true
		},
		"price": {
			"currency": "USD",
			"season": "unknown",
			"sources": [],
			"checked": "2026-12-28"
		},
		"passes": ["Indy"],
		"part": 9,
		"cams": "https://sunlightmtn.com/explore/mountain-status/"
	},
	{
		"id": "beavercreekarrowhead",
		"name": "Beaver Creek",
		"prov": "CO",
		"town": "Avon",
		"region": "rockies",
		"lat": 39.59984,
		"lon": -106.5305,
		"baseLat": 39.60407,
		"baseLon": -106.5154,
		"top": 3482,
		"base": 2258,
		"runs": 163,
		"levels": {
			"easy": 68,
			"intermediate": 51,
			"advanced": 39,
			"expert": 5
		},
		"mix": {
			"easy": .53,
			"intermediate": .26,
			"advanced": .18,
			"expert": .03
		},
		"lifts": {
			"chair": 15,
			"gondola": 3,
			"carpet": 6
		},
		"longestRun": 8808,
		"litRuns": 1,
		"site": "https://www.beavercreek.com/",
		"statusFeed": "none",
		"season": {
			"open": "11-27",
			"close": "04-10"
		},
		"price": {
			"currency": "USD",
			"season": "unknown",
			"sources": [],
			"checked": "2026-12-28"
		},
		"passes": ["Epic"],
		"part": 9
	},
	{
		"id": "vail",
		"name": "Vail",
		"prov": "CO",
		"town": "Eagle-Vail",
		"region": "rockies",
		"lat": 39.60297,
		"lon": -106.35074,
		"baseLat": 39.63791,
		"baseLon": -106.37032,
		"top": 3525,
		"base": 2454,
		"runs": 226,
		"levels": {
			"easy": 40,
			"intermediate": 77,
			"advanced": 99,
			"expert": 10
		},
		"mix": {
			"easy": .24,
			"intermediate": .36,
			"advanced": .36,
			"expert": .03
		},
		"lifts": {
			"chair": 20,
			"gondola": 2,
			"surface": 4,
			"carpet": 6
		},
		"longestRun": 6028,
		"litRuns": 0,
		"site": "https://www.vail.com",
		"statusFeed": "none",
		"season": {
			"open": "11-27",
			"close": "04-10"
		},
		"price": {
			"currency": "USD",
			"season": "unknown",
			"sources": [],
			"checked": "2026-12-28"
		},
		"passes": ["Epic"],
		"part": 9
	},
	{
		"id": "steamboat",
		"name": "Steamboat",
		"prov": "CO",
		"town": "Steamboat Springs",
		"region": "rockies",
		"lat": 40.45544,
		"lon": -106.77518,
		"baseLat": 40.45707,
		"baseLon": -106.80336,
		"top": 3211,
		"base": 2105,
		"runs": 196,
		"levels": {
			"easy": 27,
			"intermediate": 71,
			"advanced": 79,
			"expert": 16,
			"unrated": 3
		},
		"mix": {
			"easy": .21,
			"intermediate": .34,
			"advanced": .4,
			"expert": .05,
			"unrated": .01
		},
		"lifts": {
			"chair": 15,
			"gondola": 4,
			"carpet": 5
		},
		"longestRun": 2704,
		"litRuns": 7,
		"site": "https://www.steamboat.com/",
		"statusFeed": "runs",
		"season": {
			"open": "11-27",
			"close": "04-04"
		},
		"price": {
			"currency": "USD",
			"season": "unknown",
			"sources": [],
			"checked": "2026-12-28"
		},
		"passes": ["Ikon"],
		"part": 9
	},
	{
		"id": "howelsonhill",
		"name": "Howelsen Hill",
		"prov": "CO",
		"town": "Steamboat Springs",
		"region": "rockies",
		"lat": 40.48148,
		"lon": -106.83872,
		"baseLat": 40.48332,
		"baseLon": -106.83848,
		"top": 2185,
		"base": 2045,
		"runs": 15,
		"levels": {
			"easy": 5,
			"intermediate": 5,
			"advanced": 5
		},
		"mix": {
			"easy": .65,
			"intermediate": .23,
			"advanced": .12
		},
		"lifts": {
			"chair": 1,
			"surface": 1,
			"carpet": 1
		},
		"longestRun": 2259,
		"litRuns": 1,
		"site": "https://steamboatsprings.net/131/Howelsen-Hill-Ski-Area",
		"statusFeed": "none",
		"season": {
			"open": "11-28",
			"close": "03-28",
			"set": true
		},
		"price": {
			"currency": "USD",
			"adult": 55,
			"season": "2026-27",
			"sources": ["https://www.steamboatsprings.net/298/Lift-Tickets"],
			"checked": "2026-12-28",
			"child": 40
		},
		"passes": ["Indy"],
		"part": 9
	},
	{
		"id": "pinecreek",
		"name": "Pine Creek",
		"prov": "WY",
		"town": null,
		"region": "northrockies",
		"lat": 42.09582,
		"lon": -110.82319,
		"baseLat": 42.10325,
		"baseLon": -110.8284,
		"top": 2506,
		"base": 2092,
		"runs": 29,
		"levels": {
			"easy": 4,
			"intermediate": 12,
			"advanced": 11,
			"unrated": 2
		},
		"mix": {
			"easy": .27,
			"intermediate": .38,
			"advanced": .24,
			"unrated": .11
		},
		"lifts": {
			"chair": 1,
			"carpet": 1
		},
		"longestRun": 1740,
		"litRuns": 0,
		"site": "https://www.pinecreekskiresort.com/",
		"statusFeed": "none",
		"season": {
			"open": "12-18",
			"close": "04-08",
			"set": true
		},
		"price": {
			"currency": "USD",
			"season": "unknown",
			"sources": [],
			"checked": "2026-12-28"
		},
		"passes": [],
		"part": 9,
		"cams": "https://www.pinecreekskiresort.com/weather"
	},
	{
		"id": "hogadonbasin",
		"name": "Hogadon Basin",
		"prov": "WY",
		"town": "Casper Mountain",
		"region": "northrockies",
		"lat": 42.74692,
		"lon": -106.34099,
		"baseLat": 42.74954,
		"baseLon": -106.34374,
		"top": 2412,
		"base": 2234,
		"runs": 21,
		"levels": {
			"easy": 2,
			"intermediate": 5,
			"advanced": 13,
			"unrated": 1
		},
		"mix": {
			"easy": .21,
			"intermediate": .23,
			"advanced": .38,
			"unrated": .18
		},
		"lifts": {
			"chair": 1,
			"carpet": 1
		},
		"longestRun": 1027,
		"litRuns": 0,
		"site": "https://www.casperwy.gov/explore/hogadon_basin_ski_area/index.php",
		"statusFeed": "none",
		"season": {
			"open": "12-05",
			"close": "04-08",
			"set": true
		},
		"price": {
			"currency": "USD",
			"season": "unknown",
			"sources": [],
			"checked": "2026-12-28"
		},
		"passes": [],
		"part": 9
	},
	{
		"id": "snowyrange",
		"name": "Snowy Range",
		"prov": "WY",
		"town": null,
		"region": "northrockies",
		"lat": 41.33761,
		"lon": -106.17805,
		"baseLat": 41.34102,
		"baseLon": -106.18201,
		"top": 2939,
		"base": 2674,
		"runs": 35,
		"levels": {
			"easy": 9,
			"intermediate": 16,
			"advanced": 10
		},
		"mix": {
			"easy": .31,
			"intermediate": .46,
			"advanced": .23
		},
		"lifts": {
			"chair": 4,
			"carpet": 1
		},
		"longestRun": 1652,
		"litRuns": 0,
		"site": "https://snowyrangeski.com/",
		"statusFeed": "none",
		"season": {
			"open": "12-04",
			"close": "04-08",
			"set": true
		},
		"price": {
			"currency": "USD",
			"season": "unknown",
			"sources": [],
			"checked": "2026-12-28"
		},
		"passes": [],
		"part": 10,
		"cams": "https://snowyrangeski.com/webcams/"
	},
	{
		"id": "copper",
		"name": "Copper Mountain",
		"prov": "CO",
		"town": "Copper Mountain",
		"region": "rockies",
		"lat": 39.47767,
		"lon": -106.16125,
		"baseLat": 39.49972,
		"baseLon": -106.15487,
		"top": 3756,
		"base": 2959,
		"runs": 147,
		"levels": {
			"easy": 32,
			"intermediate": 37,
			"advanced": 53,
			"expert": 25
		},
		"mix": {
			"easy": .28,
			"intermediate": .31,
			"advanced": .32,
			"expert": .09
		},
		"lifts": {
			"chair": 15,
			"gondola": 1,
			"surface": 3,
			"carpet": 3
		},
		"longestRun": 2940,
		"litRuns": 0,
		"site": "https://www.coppercolorado.com/",
		"statusFeed": "none",
		"season": {
			"open": "11-27",
			"close": "04-10"
		},
		"price": {
			"currency": "USD",
			"season": "unknown",
			"sources": [],
			"checked": "2026-12-28"
		},
		"passes": ["Ikon"],
		"part": 10
	},
	{
		"id": "breckenridge",
		"name": "Breckenridge",
		"prov": "CO",
		"town": "Breckenridge",
		"region": "rockies",
		"lat": 39.47538,
		"lon": -106.07851,
		"baseLat": 39.47543,
		"baseLon": -106.04795,
		"top": 3913,
		"base": 2918,
		"runs": 134,
		"levels": {
			"easy": 28,
			"intermediate": 42,
			"advanced": 55,
			"expert": 9
		},
		"mix": {
			"easy": .23,
			"intermediate": .42,
			"advanced": .32,
			"expert": .03
		},
		"lifts": {
			"chair": 20,
			"gondola": 1,
			"surface": 4,
			"carpet": 4
		},
		"longestRun": 3548,
		"litRuns": 0,
		"site": "https://www.breckenridge.com/",
		"statusFeed": "none",
		"season": {
			"open": "11-27",
			"close": "04-10"
		},
		"price": {
			"currency": "USD",
			"season": "unknown",
			"sources": [],
			"checked": "2026-12-28"
		},
		"passes": ["Epic"],
		"part": 10
	},
	{
		"id": "keystone",
		"name": "Keystone",
		"prov": "CO",
		"town": "Keystone",
		"region": "rockies",
		"lat": 39.5718,
		"lon": -105.93436,
		"baseLat": 39.60453,
		"baseLon": -105.95653,
		"top": 3742,
		"base": 2829,
		"runs": 156,
		"levels": {
			"easy": 26,
			"intermediate": 47,
			"advanced": 72,
			"expert": 11
		},
		"mix": {
			"easy": .18,
			"intermediate": .34,
			"advanced": .43,
			"expert": .06
		},
		"lifts": {
			"chair": 11,
			"gondola": 2,
			"carpet": 7
		},
		"longestRun": 4882,
		"litRuns": 26,
		"site": "https://www.keystoneresort.com/",
		"statusFeed": "none",
		"season": {
			"open": "11-27",
			"close": "04-10"
		},
		"price": {
			"currency": "USD",
			"season": "unknown",
			"sources": [],
			"checked": "2026-12-28"
		},
		"passes": ["Epic"],
		"part": 10
	},
	{
		"id": "lovelandbasin",
		"name": "Loveland Basin",
		"prov": "CO",
		"town": null,
		"region": "rockies",
		"lat": 39.67888,
		"lon": -105.91071,
		"baseLat": 39.67992,
		"baseLon": -105.89765,
		"top": 3866,
		"base": 3318,
		"runs": 87,
		"levels": {
			"easy": 12,
			"intermediate": 38,
			"advanced": 21,
			"expert": 15,
			"unrated": 1
		},
		"mix": {
			"easy": .13,
			"intermediate": .48,
			"advanced": .2,
			"expert": .2
		},
		"lifts": { "chair": 7 },
		"longestRun": 2733,
		"litRuns": 0,
		"site": "https://www.skiloveland.com/",
		"statusFeed": "none",
		"season": {
			"open": "11-07",
			"close": "04-10"
		},
		"price": {
			"currency": "USD",
			"adult": 159,
			"season": "2026-27",
			"sources": ["https://skiloveland.com/lift-tickets/"],
			"checked": "2026-12-28",
			"child": 45
		},
		"passes": ["Indy"],
		"part": 10,
		"cams": "https://skiloveland.com/webcams"
	},
	{
		"id": "granbyranch",
		"name": "Granby Ranch",
		"prov": "CO",
		"town": "Granby",
		"region": "rockies",
		"lat": 40.04222,
		"lon": -105.90273,
		"baseLat": 40.04431,
		"baseLon": -105.90673,
		"top": 2794,
		"base": 2540,
		"runs": 39,
		"levels": {
			"easy": 13,
			"intermediate": 15,
			"advanced": 11
		},
		"mix": {
			"easy": .27,
			"intermediate": .58,
			"advanced": .16
		},
		"lifts": {
			"chair": 4,
			"surface": 1
		},
		"longestRun": 1963,
		"litRuns": 4,
		"site": "https://granbyranch.com/",
		"statusFeed": "none",
		"season": {
			"open": "11-25",
			"close": "04-10"
		},
		"price": {
			"currency": "USD",
			"season": "unknown",
			"sources": [],
			"checked": "2026-12-28"
		},
		"passes": ["Indy"],
		"part": 10,
		"cams": "https://granbyranch.com/live-web-cams/"
	},
	{
		"id": "lovelandvalley",
		"name": "Loveland Valley",
		"prov": "CO",
		"town": null,
		"region": "rockies",
		"lat": 39.6816,
		"lon": -105.87932,
		"baseLat": 39.68499,
		"baseLon": -105.88421,
		"top": 3492,
		"base": 3243,
		"runs": 7,
		"levels": {
			"easy": 4,
			"intermediate": 3
		},
		"mix": {
			"easy": .6,
			"intermediate": .4
		},
		"lifts": {
			"chair": 2,
			"carpet": 2
		},
		"longestRun": 1827,
		"litRuns": 0,
		"site": "https://skiloveland.com/",
		"statusFeed": "none",
		"season": {
			"open": "12-12",
			"close": "04-04",
			"set": true
		},
		"price": {
			"currency": "USD",
			"adult": 60,
			"season": "2026-27",
			"sources": ["https://skiloveland.com/lift-tickets/"],
			"checked": "2026-12-28",
			"child": 35
		},
		"passes": ["Indy"],
		"part": 10,
		"cams": "https://skiloveland.com/webcams"
	},
	{
		"id": "arapahoebasin",
		"name": "Arapahoe Basin",
		"prov": "CO",
		"town": null,
		"region": "rockies",
		"lat": 39.62667,
		"lon": -105.87462,
		"baseLat": 39.64117,
		"baseLon": -105.87486,
		"top": 3802,
		"base": 3289,
		"runs": 169,
		"levels": {
			"easy": 5,
			"intermediate": 35,
			"advanced": 56,
			"expert": 73
		},
		"mix": {
			"easy": .05,
			"intermediate": .27,
			"advanced": .35,
			"expert": .34
		},
		"lifts": {
			"chair": 6,
			"surface": 1,
			"carpet": 1
		},
		"longestRun": 1873,
		"litRuns": 1,
		"site": "https://www.arapahoebasin.com/",
		"statusFeed": "runs",
		"season": {
			"open": "11-27",
			"close": "04-10"
		},
		"price": {
			"currency": "USD",
			"season": "unknown",
			"sources": [],
			"checked": "2026-12-28"
		},
		"passes": ["Ikon"],
		"part": 10,
		"cams": "https://www.arapahoebasin.com/mountain-cams/"
	},
	{
		"id": "apache",
		"name": "Ski Apache",
		"prov": "NM",
		"town": null,
		"region": "rockies",
		"lat": 33.39258,
		"lon": -105.79971,
		"baseLat": 33.39668,
		"baseLon": -105.78904,
		"top": 3491,
		"base": 2943,
		"runs": 44,
		"levels": {
			"easy": 7,
			"intermediate": 15,
			"advanced": 22
		},
		"mix": {
			"easy": .25,
			"intermediate": .37,
			"advanced": .38
		},
		"lifts": {
			"chair": 8,
			"gondola": 1
		},
		"longestRun": 3234,
		"litRuns": 0,
		"site": "https://www.skiapache.com/",
		"statusFeed": "none",
		"season": {
			"open": "12-05",
			"close": "04-10"
		},
		"price": {
			"currency": "USD",
			"adult": 195,
			"season": "2026-27",
			"sources": ["https://www.skiapache.com/winter-lift-tickets/"],
			"checked": "2026-12-28"
		},
		"passes": [],
		"part": 10,
		"cams": "https://www.skiapache.com/mountain-info/live-webcams/"
	},
	{
		"id": "santafesantafeq38555",
		"name": "Ski Santa Fe",
		"prov": "NM",
		"town": null,
		"region": "rockies",
		"lat": 35.79132,
		"lon": -105.78955,
		"baseLat": 35.79657,
		"baseLon": -105.802,
		"top": 3686,
		"base": 3151,
		"runs": 84,
		"levels": {
			"easy": 12,
			"intermediate": 27,
			"advanced": 39,
			"expert": 5,
			"unrated": 1
		},
		"mix": {
			"easy": .25,
			"intermediate": .38,
			"advanced": .34,
			"unrated": .03
		},
		"lifts": {
			"chair": 5,
			"carpet": 2
		},
		"longestRun": 1977,
		"litRuns": 1,
		"site": "https://www.skisantafe.com/",
		"statusFeed": "none",
		"season": {
			"open": "11-26",
			"close": "04-04"
		},
		"price": {
			"currency": "USD",
			"adult": 132,
			"season": "2026-27",
			"sources": ["https://www.skisantafe.com/tickets-passes/day-tickets"],
			"checked": "2026-12-28",
			"weekday": 110,
			"child": 76
		},
		"passes": [],
		"part": 10,
		"cams": "https://www.skisantafe.com/conditions/webcams"
	},
	{
		"id": "winterpark",
		"name": "Winter Park",
		"prov": "CO",
		"town": "Winter Park",
		"region": "rockies",
		"lat": 39.86393,
		"lon": -105.77799,
		"baseLat": 39.88656,
		"baseLon": -105.76383,
		"top": 3654,
		"base": 2771,
		"runs": 175,
		"levels": {
			"easy": 34,
			"intermediate": 45,
			"advanced": 65,
			"expert": 30,
			"unrated": 1
		},
		"mix": {
			"easy": .25,
			"intermediate": .34,
			"advanced": .33,
			"expert": .09
		},
		"lifts": {
			"chair": 18,
			"gondola": 2,
			"surface": 2,
			"carpet": 3
		},
		"longestRun": 7699,
		"litRuns": 0,
		"site": "https://www.winterparkresort.com",
		"statusFeed": "runs",
		"season": {
			"open": "11-27",
			"close": "04-10"
		},
		"price": {
			"currency": "USD",
			"season": "unknown",
			"sources": [],
			"checked": "2026-12-28"
		},
		"passes": ["Ikon"],
		"part": 10,
		"cams": "https://www.winterparkresort.com/the-mountain/mountain-cams"
	},
	{
		"id": "cloudcroft",
		"name": "Ski Cloudcroft",
		"prov": "NM",
		"town": "Cloudcroft",
		"region": "rockies",
		"lat": 32.9483,
		"lon": -105.7087,
		"baseLat": 32.95132,
		"baseLon": -105.70606,
		"top": 2731,
		"base": 2539,
		"runs": 27,
		"levels": {
			"easy": 8,
			"intermediate": 10,
			"advanced": 6,
			"expert": 2,
			"unrated": 1
		},
		"mix": {
			"easy": .48,
			"intermediate": .24,
			"advanced": .22,
			"expert": .04,
			"unrated": .02
		},
		"lifts": {
			"chair": 1,
			"carpet": 1
		},
		"longestRun": 1518,
		"litRuns": 0,
		"site": "https://skicloudcroft.net",
		"statusFeed": "none",
		"season": {
			"open": "12-15",
			"close": "04-10"
		},
		"price": {
			"currency": "USD",
			"season": "unknown",
			"sources": [],
			"checked": "2026-12-28"
		},
		"passes": [],
		"part": 10
	},
	{
		"id": "eldora",
		"name": "Eldora",
		"prov": "CO",
		"town": "Eldora",
		"region": "rockies",
		"lat": 39.94146,
		"lon": -105.59468,
		"baseLat": 39.93547,
		"baseLon": -105.58034,
		"top": 3232,
		"base": 2822,
		"runs": 62,
		"levels": {
			"easy": 10,
			"intermediate": 31,
			"advanced": 11,
			"expert": 10
		},
		"mix": {
			"easy": .1,
			"intermediate": .53,
			"advanced": .25,
			"expert": .12
		},
		"lifts": {
			"chair": 7,
			"surface": 1,
			"carpet": 2
		},
		"longestRun": 1589,
		"litRuns": 0,
		"site": "https://www.eldora.com/",
		"statusFeed": "none",
		"season": {
			"open": "11-27",
			"close": "04-10"
		},
		"price": {
			"currency": "USD",
			"season": "unknown",
			"sources": [],
			"checked": "2026-12-28"
		},
		"passes": ["Ikon"],
		"part": 11
	},
	{
		"id": "sipapusummer",
		"name": "Sipapu",
		"prov": "NM",
		"town": null,
		"region": "rockies",
		"lat": 36.1494,
		"lon": -105.55288,
		"baseLat": 36.15391,
		"baseLon": -105.54958,
		"top": 2821,
		"base": 2498,
		"runs": 42,
		"levels": {
			"easy": 8,
			"intermediate": 18,
			"advanced": 13,
			"expert": 3
		},
		"mix": {
			"easy": .23,
			"intermediate": .34,
			"advanced": .32,
			"expert": .1,
			"unrated": .01
		},
		"lifts": {
			"chair": 4,
			"surface": 1,
			"carpet": 1
		},
		"longestRun": 1438,
		"litRuns": 0,
		"site": "https://www.sipapu.ski/",
		"statusFeed": "none",
		"season": {
			"open": "11-20",
			"close": "04-10",
			"set": true
		},
		"price": {
			"currency": "USD",
			"season": "unknown",
			"sources": [],
			"checked": "2026-12-28"
		},
		"passes": [],
		"part": 11,
		"cams": "https://www.sipapu.ski/the-mountain/sipapu-webcams/"
	},
	{
		"id": "echo",
		"name": "Echo Mountain",
		"prov": "CO",
		"town": null,
		"region": "rockies",
		"lat": 39.6857,
		"lon": -105.52125,
		"baseLat": 39.68834,
		"baseLon": -105.52016,
		"top": 3246,
		"base": 3066,
		"runs": 8,
		"levels": {
			"easy": 5,
			"intermediate": 2,
			"advanced": 1
		},
		"mix": {
			"easy": .66,
			"intermediate": .34
		},
		"lifts": {
			"chair": 1,
			"carpet": 1
		},
		"longestRun": 1282,
		"litRuns": 0,
		"site": "https://echomtn.com/",
		"statusFeed": "none",
		"season": {
			"open": "12-26",
			"close": "04-10",
			"set": true
		},
		"price": {
			"currency": "USD",
			"season": "unknown",
			"sources": [],
			"checked": "2026-12-28"
		},
		"passes": ["Indy"],
		"part": 11
	},
	{
		"id": "taosvalley",
		"name": "Taos Ski Valley",
		"prov": "NM",
		"town": "Taos Ski Valley",
		"region": "rockies",
		"lat": 36.5789,
		"lon": -105.45088,
		"baseLat": 36.59594,
		"baseLon": -105.45337,
		"top": 3794,
		"base": 2851,
		"runs": 116,
		"levels": {
			"easy": 16,
			"intermediate": 20,
			"advanced": 27,
			"expert": 51,
			"unrated": 2
		},
		"mix": {
			"easy": .27,
			"intermediate": .16,
			"advanced": .21,
			"expert": .34,
			"unrated": .02
		},
		"lifts": {
			"chair": 9,
			"gondola": 1,
			"carpet": 4
		},
		"longestRun": 4254,
		"litRuns": 0,
		"site": "https://www.skitaos.com/",
		"statusFeed": "none",
		"season": {
			"open": "11-26",
			"close": "04-10"
		},
		"price": {
			"currency": "USD",
			"season": "unknown",
			"sources": [],
			"checked": "2026-12-28"
		},
		"passes": ["Ikon", "Mountain Collective"],
		"part": 11,
		"cams": "https://www.skitaos.com/weather"
	},
	{
		"id": "redriver",
		"name": "Red River",
		"prov": "NM",
		"town": "Red River",
		"region": "rockies",
		"lat": 36.69866,
		"lon": -105.40879,
		"baseLat": 36.70695,
		"baseLon": -105.41162,
		"top": 3132,
		"base": 2635,
		"runs": 69,
		"levels": {
			"easy": 23,
			"intermediate": 20,
			"advanced": 26
		},
		"mix": {
			"easy": .37,
			"intermediate": .34,
			"advanced": .29
		},
		"lifts": {
			"chair": 5,
			"carpet": 2
		},
		"longestRun": 1203,
		"litRuns": 0,
		"site": "https://www.redriverskiarea.com/",
		"statusFeed": "none",
		"season": {
			"open": "11-27",
			"close": "03-21"
		},
		"price": {
			"currency": "USD",
			"adult": 118,
			"season": "2026-27",
			"sources": ["https://www.redriverskiarea.com/winter/tickets/lift-tickets/"],
			"checked": "2026-12-28",
			"weekday": 102
		},
		"passes": [],
		"part": 11,
		"cams": "https://www.redriverskiarea.com/explore/about/webcams/"
	},
	{
		"id": "angelfire",
		"name": "Angel Fire",
		"prov": "NM",
		"town": "Angel Fire",
		"region": "rockies",
		"lat": 36.3794,
		"lon": -105.24883,
		"baseLat": 36.38677,
		"baseLon": -105.27306,
		"top": 3256,
		"base": 2617,
		"runs": 94,
		"levels": {
			"easy": 23,
			"intermediate": 48,
			"advanced": 23
		},
		"mix": {
			"easy": .29,
			"intermediate": .47,
			"advanced": .24
		},
		"lifts": {
			"chair": 6,
			"carpet": 2
		},
		"longestRun": 4092,
		"litRuns": 1,
		"site": "https://www.angelfireresort.com/",
		"statusFeed": "none",
		"season": {
			"open": "12-11",
			"close": "03-21"
		},
		"price": {
			"currency": "USD",
			"adult": 164,
			"season": "2026-27",
			"sources": ["https://www.angelfireresort.com/activities/winter-activities/skiing-and-snowboarding/lift-tickets/"],
			"checked": "2026-12-28"
		},
		"passes": [],
		"part": 11,
		"cams": "https://www.angelfireresort.com/weather/"
	},
	{
		"id": "cuchara",
		"name": "Cuchara Mountain Park",
		"prov": "CO",
		"town": null,
		"region": "rockies",
		"lat": 37.34166,
		"lon": -105.13156,
		"baseLat": 37.34911,
		"baseLon": -105.12431,
		"top": 2903,
		"base": 2823,
		"runs": 33,
		"levels": {
			"easy": 10,
			"intermediate": 13,
			"advanced": 7,
			"expert": 2,
			"unrated": 1
		},
		"mix": {
			"easy": .37,
			"intermediate": .45,
			"advanced": .12,
			"expert": .05,
			"unrated": .01
		},
		"lifts": { "chair": 1 },
		"longestRun": 3367,
		"litRuns": 0,
		"site": "https://cucharamountainpark.org",
		"statusFeed": "none",
		"season": {
			"open": "12-12",
			"close": "04-10",
			"days": [
				0,
				5,
				6
			]
		},
		"price": {
			"currency": "USD",
			"adult": 50,
			"season": "2026-27",
			"sources": ["https://www.cpr.org/2026/12/11/cuchara-mountain-upgrades-2027/"],
			"checked": "2026-12-28"
		},
		"passes": ["Indy"],
		"part": 11
	},
	{
		"id": "sundownia",
		"name": "Sundown",
		"prov": "IA",
		"town": "Asbury",
		"region": "midwest",
		"lat": 42.5165,
		"lon": -90.82279,
		"baseLat": 42.51803,
		"baseLon": -90.82667,
		"top": 351,
		"base": 220,
		"runs": 20,
		"levels": {
			"easy": 8,
			"intermediate": 6,
			"advanced": 2,
			"expert": 4
		},
		"mix": {
			"easy": .35,
			"intermediate": .27,
			"advanced": .05,
			"expert": .33
		},
		"lifts": {
			"chair": 4,
			"carpet": 2
		},
		"longestRun": 406,
		"litRuns": 0,
		"site": "https://sundownmtn.com/",
		"statusFeed": "none",
		"season": {
			"open": "12-05",
			"close": "03-20"
		},
		"price": {
			"currency": "USD",
			"season": "unknown",
			"sources": [],
			"checked": "2026-12-28"
		},
		"passes": ["Indy"],
		"part": 11,
		"cams": "https://sundownmtn.com/live-webcams-at-sundown-mountain-resort/"
	},
	{
		"id": "hiddenvalleymo",
		"name": "Hidden Valley",
		"prov": "MO",
		"town": "Wildwood",
		"region": "midwest",
		"lat": 38.53538,
		"lon": -90.6556,
		"baseLat": 38.53682,
		"baseLon": -90.65203,
		"top": 260,
		"base": 170,
		"runs": 13,
		"levels": {
			"easy": 4,
			"intermediate": 6,
			"advanced": 3
		},
		"mix": {
			"easy": .18,
			"intermediate": .51,
			"advanced": .32
		},
		"lifts": {
			"chair": 5,
			"surface": 1,
			"carpet": 2
		},
		"longestRun": 471,
		"litRuns": 0,
		"site": "https://www.hiddenvalleyski.com/",
		"statusFeed": "none",
		"season": {
			"open": "12-26",
			"close": "03-20"
		},
		"price": {
			"currency": "USD",
			"season": "unknown",
			"sources": [],
			"checked": "2026-12-28"
		},
		"passes": ["Epic"],
		"part": 11
	},
	{
		"id": "chestnut",
		"name": "Chestnut",
		"prov": "IL",
		"town": null,
		"region": "midwest",
		"lat": 42.31735,
		"lon": -90.39777,
		"baseLat": 42.31857,
		"baseLon": -90.40181,
		"top": 309,
		"base": 184,
		"runs": 22,
		"levels": {
			"easy": 4,
			"intermediate": 11,
			"advanced": 4,
			"unrated": 3
		},
		"mix": {
			"easy": .18,
			"intermediate": .54,
			"advanced": .24,
			"unrated": .04
		},
		"lifts": {
			"chair": 6,
			"surface": 1,
			"carpet": 1
		},
		"longestRun": 600,
		"litRuns": 0,
		"site": "https://www.chestnutmtn.com/",
		"statusFeed": "none",
		"season": {
			"open": "12-05",
			"close": "03-20"
		},
		"price": {
			"currency": "USD",
			"adult": 89,
			"season": "2026-27",
			"sources": ["https://www.chestnutmtn.com/activity/rates/"],
			"checked": "2026-12-28",
			"weekday": 55
		},
		"passes": ["Indy"],
		"part": 11,
		"cams": "https://www.chestnutmtn.com/live-cameras/"
	},
	{
		"id": "bittersweet",
		"name": "Bittersweet",
		"prov": "MI",
		"town": "Otsego",
		"region": "midwest",
		"lat": 42.46503,
		"lon": -85.76069,
		"baseLat": 42.4668,
		"baseLon": -85.75745,
		"top": 309,
		"base": 215,
		"runs": 16,
		"levels": {
			"easy": 5,
			"intermediate": 7,
			"advanced": 4
		},
		"mix": {
			"easy": .27,
			"intermediate": .46,
			"advanced": .28
		},
		"lifts": {
			"chair": 6,
			"surface": 1,
			"carpet": 3
		},
		"longestRun": 644,
		"litRuns": 0,
		"site": "https://skibittersweet.com/",
		"statusFeed": "none",
		"season": {
			"open": "12-05",
			"close": "03-20"
		},
		"price": {
			"currency": "USD",
			"adult": 74,
			"season": "2026-27",
			"sources": ["https://skibittersweet.com/lift-tickets/"],
			"checked": "2026-12-28",
			"weekday": 56
		},
		"passes": [],
		"part": 11,
		"cams": "https://skibittersweet.com/mountain-cams/"
	},
	{
		"id": "perfectnorthslopes",
		"name": "Perfect North Slopes",
		"prov": "IN",
		"town": "Lawrenceburg",
		"region": "midwest",
		"lat": 39.14558,
		"lon": -84.88689,
		"baseLat": 39.14871,
		"baseLon": -84.88793,
		"top": 259,
		"base": 146,
		"runs": 22,
		"levels": {
			"easy": 2,
			"intermediate": 14,
			"advanced": 3,
			"expert": 3
		},
		"mix": {
			"easy": .03,
			"intermediate": .77,
			"advanced": .14,
			"expert": .07
		},
		"lifts": {
			"chair": 5,
			"surface": 2,
			"carpet": 7
		},
		"longestRun": 814,
		"litRuns": 3,
		"site": "https://www.perfectnorth.com/",
		"statusFeed": "none",
		"season": {
			"open": "12-05",
			"close": "03-20"
		},
		"price": {
			"currency": "USD",
			"adult": 89,
			"season": "2026-27",
			"sources": ["https://perfectnorth.com/lift-tickets/"],
			"checked": "2026-12-28",
			"child": 64
		},
		"passes": [],
		"part": 11,
		"cams": "https://perfectnorth.com/snow-cams/"
	},
	{
		"id": "bridgerbowl",
		"name": "Bridger Bowl",
		"prov": "MT",
		"town": "Bridger",
		"region": "northrockies",
		"lat": 45.81641,
		"lon": -110.91469,
		"baseLat": 45.81732,
		"baseLon": -110.89715,
		"top": 2645,
		"base": 1865,
		"runs": 61,
		"levels": {
			"easy": 12,
			"intermediate": 29,
			"advanced": 14,
			"expert": 6
		},
		"mix": {
			"easy": .26,
			"intermediate": .53,
			"advanced": .2,
			"expert": .01
		},
		"lifts": {
			"chair": 8,
			"surface": 1,
			"carpet": 3
		},
		"longestRun": 2354,
		"litRuns": 0,
		"site": "https://bridgerbowl.com",
		"statusFeed": "none",
		"season": {
			"open": "12-11",
			"close": "04-08"
		},
		"price": {
			"currency": "USD",
			"season": "unknown",
			"sources": [],
			"checked": "2026-12-28"
		},
		"passes": [],
		"part": 12,
		"cams": "https://bridgerbowl.com/weather/webcams"
	},
	{
		"id": "jacksonhole",
		"name": "Jackson Hole",
		"prov": "WY",
		"town": "Teton Village",
		"region": "northrockies",
		"lat": 43.59487,
		"lon": -110.84945,
		"baseLat": 43.58754,
		"baseLon": -110.82789,
		"top": 3170,
		"base": 1929,
		"runs": 138,
		"levels": {
			"easy": 8,
			"intermediate": 53,
			"advanced": 52,
			"expert": 25
		},
		"mix": {
			"easy": .08,
			"intermediate": .48,
			"advanced": .33,
			"expert": .11
		},
		"lifts": {
			"chair": 10,
			"gondola": 4,
			"surface": 1,
			"carpet": 2
		},
		"longestRun": 3694,
		"litRuns": 0,
		"site": "https://www.jacksonhole.com",
		"statusFeed": "none",
		"season": {
			"open": "11-27",
			"close": "04-08"
		},
		"price": {
			"currency": "USD",
			"season": "unknown",
			"sources": [],
			"checked": "2026-12-28"
		},
		"passes": ["Ikon", "Mountain Collective"],
		"part": 12
	},
	{
		"id": "king",
		"name": "Snow King Mountain",
		"prov": "WY",
		"town": "Jackson",
		"region": "northrockies",
		"lat": 43.46567,
		"lon": -110.75867,
		"baseLat": 43.47253,
		"baseLon": -110.76074,
		"top": 2416,
		"base": 1902,
		"runs": 34,
		"levels": {
			"easy": 5,
			"intermediate": 14,
			"advanced": 9,
			"expert": 6
		},
		"mix": {
			"easy": .27,
			"intermediate": .36,
			"advanced": .26,
			"expert": .11
		},
		"lifts": {
			"chair": 3,
			"gondola": 1,
			"surface": 1,
			"carpet": 4
		},
		"longestRun": 3009,
		"litRuns": 0,
		"site": "https://snowkingmountain.com/",
		"statusFeed": "none",
		"season": {
			"open": "12-05",
			"close": "04-08"
		},
		"price": {
			"currency": "USD",
			"season": "unknown",
			"sources": [],
			"checked": "2026-12-28"
		},
		"passes": ["Indy"],
		"part": 12
	},
	{
		"id": "showdown",
		"name": "Showdown",
		"prov": "MT",
		"town": null,
		"region": "northrockies",
		"lat": 46.83585,
		"lon": -110.70847,
		"baseLat": 46.83582,
		"baseLon": -110.70045,
		"top": 2495,
		"base": 2092,
		"runs": 37,
		"levels": {
			"easy": 11,
			"intermediate": 15,
			"advanced": 11
		},
		"mix": {
			"easy": .37,
			"intermediate": .46,
			"advanced": .17
		},
		"lifts": {
			"chair": 3,
			"carpet": 1
		},
		"longestRun": 2510,
		"litRuns": 0,
		"site": "https://www.showdownmontana.com/",
		"statusFeed": "none",
		"season": {
			"open": "12-19",
			"close": "04-04",
			"days": [
				0,
				3,
				4,
				5,
				6
			]
		},
		"price": {
			"currency": "USD",
			"adult": 75,
			"season": "2026-27",
			"sources": ["https://www.showdownmontana.com/lift-tickets"],
			"checked": "2026-12-28",
			"child": 40
		},
		"passes": ["Indy"],
		"part": 12,
		"cams": "https://www.showdownmontana.com/mountain-cams"
	},
	{
		"id": "hiddenvalleyab",
		"name": "Hidden Valley",
		"prov": "AB",
		"town": null,
		"region": "west",
		"lat": 49.65358,
		"lon": -110.26946,
		"baseLat": 49.65775,
		"baseLon": -110.26146,
		"top": 1437,
		"base": 1278,
		"runs": 18,
		"levels": {
			"easy": 4,
			"intermediate": 3,
			"advanced": 2,
			"unrated": 9
		},
		"mix": {
			"easy": .16,
			"intermediate": .16,
			"advanced": .09,
			"unrated": .58
		},
		"lifts": {
			"chair": 1,
			"surface": 2,
			"carpet": 1
		},
		"longestRun": 1599,
		"litRuns": 0,
		"site": "https://albertaparks.ca/hiddenvalley",
		"statusFeed": "none",
		"season": {
			"open": "12-26",
			"close": "04-01",
			"set": true
		},
		"price": {
			"currency": "CAD",
			"adult": 45,
			"season": "unknown",
			"sources": ["https://www.albertaparks.ca/parks/south/cypress-hills-pp/information-facilities/special-facilities/hidden-valley-ski-resort/season-passes-lift-tickets/"],
			"checked": "2026-12-28",
			"child": 35
		},
		"passes": [],
		"lidar": 0,
		"part": 12
	},
	{
		"id": "kinosooridge",
		"name": "Kinosoo Ridge",
		"prov": "AB",
		"town": null,
		"region": "west",
		"lat": 54.43836,
		"lon": -110.01244,
		"baseLat": 54.44021,
		"baseLon": -110.01845,
		"top": 643,
		"base": 547,
		"runs": 13,
		"levels": {
			"easy": 4,
			"intermediate": 7,
			"advanced": 2
		},
		"mix": {
			"easy": .31,
			"intermediate": .61,
			"advanced": .09
		},
		"lifts": {
			"chair": 2,
			"carpet": 2
		},
		"longestRun": 1136,
		"litRuns": 0,
		"site": "https://kinosoo.ca/",
		"statusFeed": "none",
		"season": {
			"open": "12-10",
			"close": "04-01"
		},
		"price": {
			"currency": "CAD",
			"season": "unknown",
			"sources": [],
			"checked": "2026-12-28"
		},
		"passes": [],
		"lidar": .38,
		"part": 12
	},
	{
		"id": "whitepine",
		"name": "White Pine",
		"prov": "WY",
		"town": null,
		"region": "northrockies",
		"lat": 42.97252,
		"lon": -109.75158,
		"baseLat": 42.97731,
		"baseLon": -109.75789,
		"top": 2845,
		"base": 2571,
		"runs": 27,
		"levels": {
			"easy": 6,
			"intermediate": 9,
			"advanced": 12
		},
		"mix": {
			"easy": .29,
			"intermediate": .29,
			"advanced": .42
		},
		"lifts": {
			"chair": 2,
			"surface": 1
		},
		"longestRun": 1322,
		"litRuns": 0,
		"site": "https://www.whitepineresort.com/",
		"statusFeed": "none",
		"season": {
			"open": "12-11",
			"close": "03-28",
			"set": true,
			"days": [
				0,
				4,
				5,
				6
			]
		},
		"price": {
			"currency": "USD",
			"adult": 70,
			"season": "2026-27",
			"sources": ["https://www.whitepineresort.com/"],
			"checked": "2026-12-28"
		},
		"passes": ["Indy"],
		"part": 12
	},
	{
		"id": "bearpawbowl",
		"name": "Bear Paw Ski Bowl",
		"prov": "MT",
		"town": null,
		"region": "northrockies",
		"lat": 48.16224,
		"lon": -109.67523,
		"baseLat": 48.16404,
		"baseLon": -109.67035,
		"top": 1782,
		"base": 1517,
		"runs": 27,
		"levels": {
			"easy": 11,
			"intermediate": 10,
			"advanced": 6
		},
		"mix": {
			"easy": .49,
			"intermediate": .28,
			"advanced": .22
		},
		"lifts": {
			"chair": 1,
			"surface": 1
		},
		"longestRun": 756,
		"litRuns": 0,
		"site": "https://www.bearpawskibowl.org/",
		"statusFeed": "none",
		"season": {
			"open": "12-05",
			"close": "04-08"
		},
		"price": {
			"currency": "USD",
			"adult": 25,
			"season": "unknown",
			"sources": ["https://www.bearpawskibowl.org/"],
			"checked": "2026-12-28",
			"child": 20
		},
		"passes": [],
		"part": 12
	},
	{
		"id": "redlodge",
		"name": "Red Lodge Mountain",
		"prov": "MT",
		"town": null,
		"region": "northrockies",
		"lat": 45.18973,
		"lon": -109.35651,
		"baseLat": 45.19049,
		"baseLon": -109.33693,
		"top": 2857,
		"base": 2160,
		"runs": 57,
		"levels": {
			"easy": 7,
			"intermediate": 17,
			"advanced": 26,
			"expert": 7
		},
		"mix": {
			"easy": .16,
			"intermediate": .38,
			"advanced": .29,
			"expert": .17
		},
		"lifts": {
			"chair": 6,
			"carpet": 1
		},
		"longestRun": 2299,
		"litRuns": 0,
		"site": "https://www.redlodgemountain.com/",
		"statusFeed": "none",
		"season": {
			"open": "12-03",
			"close": "04-08",
			"set": true
		},
		"price": {
			"currency": "USD",
			"season": "unknown",
			"sources": [],
			"checked": "2026-12-28"
		},
		"passes": ["Indy"],
		"part": 12,
		"cams": "https://www.redlodgemountain.com/webcam/"
	},
	{
		"id": "tableregionalpark",
		"name": "Table Mountain Regional Park",
		"prov": "SK",
		"town": "Battle River No. 438",
		"region": "midwest",
		"lat": 52.81219,
		"lon": -108.60553,
		"baseLat": 52.81488,
		"baseLon": -108.60272,
		"top": 603,
		"base": 503,
		"runs": 9,
		"levels": {
			"easy": 5,
			"intermediate": 3,
			"advanced": 1
		},
		"mix": {
			"easy": .55,
			"intermediate": .42,
			"advanced": .04
		},
		"lifts": {
			"chair": 2,
			"carpet": 2
		},
		"longestRun": 855,
		"litRuns": 0,
		"site": "https://www.tablemountain.ca/",
		"statusFeed": "none",
		"season": {
			"open": "12-30",
			"close": "03-20",
			"set": true
		},
		"price": {
			"currency": "CAD",
			"adult": 50,
			"season": "2026-27",
			"sources": ["https://www.tablemountain.ca/lifts-rentals/"],
			"checked": "2026-12-28",
			"weekday": 40,
			"child": 30
		},
		"passes": [],
		"lidar": 0,
		"part": 12
	},
	{
		"id": "antelopebutte",
		"name": "Antelope Butte",
		"prov": "WY",
		"town": null,
		"region": "northrockies",
		"lat": 44.6058,
		"lon": -107.51238,
		"baseLat": 44.61146,
		"baseLon": -107.51521,
		"top": 2856,
		"base": 2562,
		"runs": 41,
		"levels": {
			"easy": 5,
			"intermediate": 10,
			"advanced": 14,
			"expert": 11,
			"unrated": 1
		},
		"mix": {
			"easy": .06,
			"intermediate": .26,
			"advanced": .22,
			"expert": .45,
			"unrated": .01
		},
		"lifts": {
			"chair": 2,
			"carpet": 1
		},
		"longestRun": 1453,
		"litRuns": 0,
		"site": "https://www.skiantelopebutte.com/",
		"statusFeed": "none",
		"season": {
			"open": "12-18",
			"close": "04-04",
			"set": true,
			"days": [
				0,
				4,
				5,
				6
			]
		},
		"price": {
			"currency": "USD",
			"season": "unknown",
			"sources": [],
			"checked": "2026-12-28"
		},
		"passes": ["Indy"],
		"part": 12,
		"cams": "https://www.ipcamlive.com/antelopebuttepowstick"
	},
	{
		"id": "meadowlark",
		"name": "Meadowlark",
		"prov": "WY",
		"town": null,
		"region": "northrockies",
		"lat": 44.16103,
		"lon": -107.21783,
		"baseLat": 44.16433,
		"baseLon": -107.21707,
		"top": 2825,
		"base": 2583,
		"runs": 21,
		"levels": {
			"easy": 6,
			"intermediate": 5,
			"advanced": 6,
			"expert": 4
		},
		"mix": {
			"easy": .38,
			"intermediate": .25,
			"advanced": .31,
			"expert": .06
		},
		"lifts": { "chair": 2 },
		"longestRun": 1694,
		"litRuns": 0,
		"site": "https://www.meadowlarklodge.com/",
		"statusFeed": "none",
		"season": {
			"open": "12-27",
			"close": "04-04",
			"set": true
		},
		"price": {
			"currency": "USD",
			"adult": 70,
			"season": "2026-27",
			"sources": ["https://www.meadowlarklodge.com/pricing-plans"],
			"checked": "2026-12-28",
			"child": 50
		},
		"passes": [],
		"part": 13
	},
	{
		"id": "terrypeak",
		"name": "Terry Peak",
		"prov": "SD",
		"town": "North Lawrence",
		"region": "midwest",
		"lat": 44.33293,
		"lon": -103.83173,
		"baseLat": 44.33683,
		"baseLon": -103.82454,
		"top": 2129,
		"base": 1804,
		"runs": 26,
		"levels": {
			"easy": 5,
			"intermediate": 12,
			"advanced": 9
		},
		"mix": {
			"easy": .3,
			"intermediate": .46,
			"advanced": .24
		},
		"lifts": {
			"chair": 4,
			"carpet": 1
		},
		"longestRun": 1460,
		"litRuns": 0,
		"site": "https://terrypeak.com/",
		"statusFeed": "none",
		"season": {
			"open": "12-05",
			"close": "03-20"
		},
		"price": {
			"currency": "USD",
			"adult": 78,
			"season": "2026-27",
			"sources": ["https://terrypeak.com/tickets-rentals/daily-lift-tickets/"],
			"checked": "2026-12-28",
			"weekday": 70,
			"child": 58
		},
		"passes": ["Indy"],
		"part": 13,
		"cams": "https://terrypeak.com/webcams"
	},
	{
		"id": "asessippi",
		"name": "Asessippi",
		"prov": "MB",
		"town": "Shellmouth-Boulton",
		"region": "midwest",
		"lat": 50.94815,
		"lon": -101.33248,
		"baseLat": 50.9487,
		"baseLon": -101.33022,
		"top": 535,
		"base": 430,
		"runs": 17,
		"levels": {
			"easy": 4,
			"intermediate": 7,
			"advanced": 6
		},
		"mix": {
			"easy": .33,
			"intermediate": .39,
			"advanced": .28
		},
		"lifts": {
			"chair": 3,
			"surface": 1
		},
		"longestRun": 1424,
		"litRuns": 0,
		"site": "https://www.asessippi.com/",
		"statusFeed": "none",
		"season": {
			"open": "12-05",
			"close": "03-20"
		},
		"price": {
			"currency": "CAD",
			"season": "unknown",
			"sources": [],
			"checked": "2026-12-28"
		},
		"passes": [],
		"lidar": 1,
		"part": 13
	},
	{
		"id": "huffhills",
		"name": "Huff Hills",
		"prov": "ND",
		"town": "East Morton",
		"region": "midwest",
		"lat": 46.62551,
		"lon": -100.72601,
		"baseLat": 46.62707,
		"baseLon": -100.72397,
		"top": 667,
		"base": 569,
		"runs": 18,
		"levels": {
			"easy": 5,
			"intermediate": 6,
			"advanced": 7
		},
		"mix": {
			"easy": .44,
			"intermediate": .29,
			"advanced": .27
		},
		"lifts": {
			"chair": 2,
			"surface": 2
		},
		"longestRun": 776,
		"litRuns": 0,
		"site": "https://www.huffhills.com/",
		"statusFeed": "none",
		"season": {
			"open": "12-05",
			"close": "03-20"
		},
		"price": {
			"currency": "USD",
			"season": "unknown",
			"sources": [],
			"checked": "2026-12-28"
		},
		"passes": ["Indy"],
		"part": 13
	},
	{
		"id": "frostfirepark",
		"name": "Frost Fire Park",
		"prov": "ND",
		"town": "North Olga",
		"region": "midwest",
		"lat": 48.91085,
		"lon": -98.06713,
		"baseLat": 48.91225,
		"baseLon": -98.06318,
		"top": 437,
		"base": 335,
		"runs": 9,
		"levels": {
			"easy": 3,
			"intermediate": 3,
			"advanced": 3
		},
		"mix": {
			"easy": .32,
			"intermediate": .36,
			"advanced": .32
		},
		"lifts": {
			"chair": 2,
			"carpet": 1
		},
		"longestRun": 451,
		"litRuns": 0,
		"site": "https://www.frostfirepark.org/",
		"statusFeed": "none",
		"season": {
			"open": "12-05",
			"close": "03-20"
		},
		"price": {
			"currency": "USD",
			"season": "unknown",
			"sources": [],
			"checked": "2026-12-28"
		},
		"passes": ["Indy"],
		"part": 13
	},
	{
		"id": "aftonalps",
		"name": "Afton Alps",
		"prov": "MN",
		"town": null,
		"region": "midwest",
		"lat": 44.8529,
		"lon": -92.78591,
		"baseLat": 44.85511,
		"baseLon": -92.77951,
		"top": 309,
		"base": 213,
		"runs": 38,
		"levels": {
			"easy": 14,
			"intermediate": 16,
			"advanced": 8
		},
		"mix": {
			"easy": .29,
			"intermediate": .5,
			"advanced": .18,
			"unrated": .03
		},
		"lifts": {
			"chair": 17,
			"carpet": 3
		},
		"longestRun": 655,
		"litRuns": 1,
		"site": "https://www.aftonalps.com/",
		"statusFeed": "none",
		"season": {
			"open": "12-05",
			"close": "03-20"
		},
		"price": {
			"currency": "USD",
			"season": "unknown",
			"sources": [],
			"checked": "2026-12-28"
		},
		"passes": ["Epic"],
		"part": 13
	},
	{
		"id": "welchvillage",
		"name": "Welch Village",
		"prov": "MN",
		"town": null,
		"region": "midwest",
		"lat": 44.55488,
		"lon": -92.73028,
		"baseLat": 44.56171,
		"baseLon": -92.73153,
		"top": 314,
		"base": 217,
		"runs": 48,
		"levels": {
			"easy": 12,
			"intermediate": 10,
			"advanced": 23,
			"expert": 3
		},
		"mix": {
			"easy": .29,
			"intermediate": .18,
			"advanced": .45,
			"expert": .07,
			"unrated": .02
		},
		"lifts": {
			"chair": 8,
			"surface": 1,
			"carpet": 1
		},
		"longestRun": 843,
		"litRuns": 0,
		"site": "https://www.welchvillage.com",
		"statusFeed": "none",
		"season": {
			"open": "12-05",
			"close": "03-20"
		},
		"price": {
			"currency": "USD",
			"adult": 86,
			"season": "2026-27",
			"sources": ["https://www.welchvillage.com/daily-tickets.cfm"],
			"checked": "2026-12-28",
			"weekday": 76,
			"child": 76
		},
		"passes": [],
		"part": 13
	},
	{
		"id": "giantsridge",
		"name": "Giants Ridge",
		"prov": "MN",
		"town": "Biwabik",
		"region": "midwest",
		"lat": 47.57489,
		"lon": -92.3078,
		"baseLat": 47.5764,
		"baseLon": -92.30378,
		"top": 561,
		"base": 432,
		"runs": 35,
		"levels": {
			"easy": 11,
			"intermediate": 17,
			"advanced": 7
		},
		"mix": {
			"easy": .38,
			"intermediate": .51,
			"advanced": .1
		},
		"lifts": {
			"chair": 5,
			"surface": 2,
			"carpet": 2
		},
		"longestRun": 857,
		"litRuns": 0,
		"site": "https://www.giantsridge.com/",
		"statusFeed": "none",
		"season": {
			"open": "12-05",
			"close": "03-20"
		},
		"price": {
			"currency": "USD",
			"season": "unknown",
			"sources": [],
			"checked": "2026-12-28"
		},
		"passes": [],
		"part": 13
	},
	{
		"id": "spirit",
		"name": "Spirit Mountain",
		"prov": "MN",
		"town": "Duluth",
		"region": "midwest",
		"lat": 46.71732,
		"lon": -92.21347,
		"baseLat": 46.71815,
		"baseLon": -92.20866,
		"top": 389,
		"base": 220,
		"runs": 20,
		"levels": {
			"easy": 6,
			"intermediate": 10,
			"advanced": 4
		},
		"mix": {
			"easy": .29,
			"intermediate": .51,
			"advanced": .2,
			"unrated": .01
		},
		"lifts": {
			"chair": 4,
			"surface": 3,
			"carpet": 1
		},
		"longestRun": 827,
		"litRuns": 16,
		"site": "https://spiritmt.com/winter",
		"statusFeed": "none",
		"season": {
			"open": "12-05",
			"close": "03-20"
		},
		"price": {
			"currency": "USD",
			"adult": 88,
			"season": "2026-27",
			"sources": ["https://spiritmt.com/winter/tickets-rentals/"],
			"checked": "2026-12-28",
			"child": 72
		},
		"passes": ["Indy"],
		"part": 13,
		"cams": "https://spiritmt.com/live-cam/"
	},
	{
		"id": "coffeemill",
		"name": "Coffee Mill",
		"prov": "MN",
		"town": "Wabasha",
		"region": "midwest",
		"lat": 44.36035,
		"lon": -92.04348,
		"baseLat": 44.36415,
		"baseLon": -92.04385,
		"top": 352,
		"base": 229,
		"runs": 12,
		"levels": {
			"easy": 4,
			"intermediate": 3,
			"advanced": 5
		},
		"mix": {
			"easy": .41,
			"intermediate": .3,
			"advanced": .29
		},
		"lifts": {
			"chair": 2,
			"surface": 1
		},
		"longestRun": 582,
		"litRuns": 0,
		"site": "https://coffeemillskiarea.com/",
		"statusFeed": "none",
		"season": {
			"open": "12-05",
			"close": "03-20"
		},
		"price": {
			"currency": "USD",
			"adult": 65,
			"season": "2026-27",
			"sources": ["https://coffeemillskiarea.com/pages/rates-passes"],
			"checked": "2026-12-28",
			"weekday": 55,
			"child": 50
		},
		"passes": ["Indy"],
		"part": 13,
		"cams": "https://coffeemillskiarea.com/pages/webcams"
	},
	{
		"id": "christie",
		"name": "Christie Mountain",
		"prov": "WI",
		"town": "Atlanta",
		"region": "midwest",
		"lat": 45.50702,
		"lon": -91.384,
		"baseLat": 45.50903,
		"baseLon": -91.38008,
		"top": 501,
		"base": 398,
		"runs": 23,
		"levels": {
			"easy": 11,
			"intermediate": 6,
			"advanced": 6
		},
		"mix": {
			"easy": .42,
			"intermediate": .33,
			"advanced": .24
		},
		"lifts": {
			"chair": 1,
			"surface": 4
		},
		"longestRun": 667,
		"litRuns": 0,
		"site": "https://www.christiemountain.com/",
		"statusFeed": "none",
		"season": {
			"open": "12-19",
			"close": "03-20"
		},
		"price": {
			"currency": "USD",
			"adult": 60,
			"season": "2026-27",
			"sources": ["https://www.christiemountain.com/tickets-passes"],
			"checked": "2026-12-28"
		},
		"passes": ["Indy"],
		"part": 13,
		"cams": "https://www.christiemountain.com/trail-map"
	},
	{
		"id": "lacrosse",
		"name": "Mt. La Crosse",
		"prov": "WI",
		"town": null,
		"region": "midwest",
		"lat": 43.74138,
		"lon": -91.18225,
		"baseLat": 43.74343,
		"baseLon": -91.18322,
		"top": 354,
		"base": 226,
		"runs": 19,
		"levels": {
			"easy": 4,
			"intermediate": 10,
			"advanced": 3,
			"expert": 2
		},
		"mix": {
			"easy": .29,
			"intermediate": .45,
			"advanced": .13,
			"expert": .13
		},
		"lifts": {
			"chair": 3,
			"carpet": 1
		},
		"longestRun": 635,
		"litRuns": 23,
		"site": "https://www.mtlacrosse.com/",
		"statusFeed": "none",
		"season": {
			"open": "12-05",
			"close": "03-20"
		},
		"price": {
			"currency": "USD",
			"adult": 85,
			"season": "2026-27",
			"sources": ["https://mtlacrosse.com/tickets-rentals/"],
			"checked": "2026-12-28",
			"weekday": 76,
			"child": 80
		},
		"passes": ["Indy"],
		"part": 13
	},
	{
		"id": "devilshead",
		"name": "Devil's Head",
		"prov": "WI",
		"town": "Greenfield",
		"region": "midwest",
		"lat": 43.42264,
		"lon": -89.62742,
		"baseLat": 43.41912,
		"baseLon": -89.62654,
		"top": 434,
		"base": 283,
		"runs": 19,
		"levels": {
			"easy": 6,
			"intermediate": 3,
			"advanced": 8,
			"expert": 2
		},
		"mix": {
			"easy": .28,
			"intermediate": .14,
			"advanced": .33,
			"expert": .1,
			"unrated": .15
		},
		"lifts": {
			"chair": 6,
			"carpet": 2
		},
		"longestRun": 907,
		"litRuns": 0,
		"site": "https://www.devilsheadresort.com/",
		"statusFeed": "none",
		"season": {
			"open": "12-05",
			"close": "03-20"
		},
		"price": {
			"currency": "USD",
			"adult": 98,
			"season": "unknown",
			"sources": ["https://www.devilsheadresort.com/ski-resort-mountain-sauk-merrimac-wi-wisconsin/lift-tickets/"],
			"checked": "2026-12-28",
			"weekday": 88,
			"child": 88
		},
		"passes": ["Ikon"],
		"part": 14,
		"cams": "https://www.devilsheadresort.com/photos-pictures-video-golf-ski-resort-sauk-merrimac-wi-wisconsin/"
	},
	{
		"id": "cascade",
		"name": "Cascade Mountain",
		"prov": "WI",
		"town": "Caledonia",
		"region": "midwest",
		"lat": 43.49912,
		"lon": -89.51347,
		"baseLat": 43.50405,
		"baseLon": -89.51894,
		"top": 380,
		"base": 254,
		"runs": 48,
		"levels": {
			"easy": 19,
			"intermediate": 17,
			"advanced": 11,
			"expert": 1
		},
		"mix": {
			"easy": .3,
			"intermediate": .3,
			"advanced": .18,
			"expert": .01,
			"unrated": .21
		},
		"lifts": {
			"chair": 8,
			"surface": 1,
			"carpet": 1
		},
		"longestRun": 754,
		"litRuns": 45,
		"site": "https://www.cascademountain.com/index.php",
		"statusFeed": "none",
		"season": {
			"open": "12-05",
			"close": "03-20"
		},
		"price": {
			"currency": "USD",
			"adult": 108,
			"season": "2026-27",
			"sources": ["https://www.cascademountain.com/lift-ticket-rates/"],
			"checked": "2026-12-28",
			"weekday": 79
		},
		"passes": [],
		"part": 14
	},
	{
		"id": "caberfaepeaks",
		"name": "Caberfae Peaks",
		"prov": "MI",
		"town": "Caberfae",
		"region": "midwest",
		"lat": 44.24172,
		"lon": -85.71807,
		"baseLat": 44.24294,
		"baseLon": -85.7208,
		"top": 466,
		"base": 357,
		"runs": 26,
		"levels": {
			"easy": 7,
			"intermediate": 9,
			"advanced": 9,
			"expert": 1
		},
		"mix": {
			"easy": .25,
			"intermediate": .38,
			"advanced": .35,
			"expert": .02
		},
		"lifts": {
			"chair": 4,
			"surface": 1
		},
		"longestRun": 679,
		"litRuns": 15,
		"site": "https://caberfaepeaks.com",
		"statusFeed": "none",
		"season": {
			"open": "12-05",
			"close": "03-20"
		},
		"price": {
			"currency": "USD",
			"adult": 84,
			"season": "2026-27",
			"sources": ["https://caberfaepeaks.com/home/lift-rates/"],
			"checked": "2026-12-28",
			"weekday": 59,
			"child": 10
		},
		"passes": [],
		"part": 14,
		"cams": "https://caberfaepeaks.com/live-cam-caberfae/"
	},
	{
		"id": "brucemoundwinter",
		"name": "Bruce Mound",
		"prov": "WI",
		"town": "Dewhurst",
		"region": "midwest",
		"lat": 44.44515,
		"lon": -90.78767,
		"baseLat": 44.44627,
		"baseLon": -90.78463,
		"top": 401,
		"base": 304,
		"runs": 12,
		"levels": {
			"easy": 1,
			"intermediate": 2,
			"advanced": 5,
			"expert": 4
		},
		"mix": {
			"easy": .05,
			"intermediate": .2,
			"advanced": .43,
			"expert": .32
		},
		"lifts": {
			"chair": 1,
			"surface": 4,
			"carpet": 1
		},
		"longestRun": 606,
		"litRuns": 0,
		"site": "https://www.clarkcountywi.gov/brucemound",
		"statusFeed": "none",
		"season": {
			"open": "12-05",
			"close": "03-20",
			"shut": "2026-12-28"
		},
		"price": {
			"currency": "USD",
			"adult": 37,
			"season": "unknown",
			"sources": ["https://www.clarkcountywi.gov/dailyrates"],
			"checked": "2026-12-28"
		},
		"passes": ["Indy"],
		"part": 14
	},
	{
		"id": "crystalmi",
		"name": "Crystal Mountain",
		"prov": "MI",
		"town": "Crystal Mountain",
		"region": "midwest",
		"lat": 44.52383,
		"lon": -85.99656,
		"baseLat": 44.51997,
		"baseLon": -85.99229,
		"top": 344,
		"base": 242,
		"runs": 54,
		"levels": {
			"easy": 13,
			"intermediate": 25,
			"advanced": 13,
			"unrated": 3
		},
		"mix": {
			"easy": .29,
			"intermediate": .44,
			"advanced": .14,
			"unrated": .14
		},
		"lifts": {
			"chair": 6,
			"carpet": 1
		},
		"longestRun": 806,
		"litRuns": 21,
		"site": "https://www.crystalmountain.com",
		"statusFeed": "none",
		"season": {
			"open": "12-05",
			"close": "03-20"
		},
		"price": {
			"currency": "USD",
			"season": "unknown",
			"sources": [],
			"checked": "2026-12-28"
		},
		"passes": ["Indy"],
		"part": 14,
		"cams": "https://www.crystalmountain.com/ski/cams-conditions/webcams"
	},
	{
		"id": "granitepeak",
		"name": "Granite Peak",
		"prov": "WI",
		"town": "Rib Mountain",
		"region": "midwest",
		"lat": 44.92506,
		"lon": -89.68559,
		"baseLat": 44.92953,
		"baseLon": -89.68065,
		"top": 574,
		"base": 372,
		"runs": 60,
		"levels": {
			"easy": 8,
			"intermediate": 17,
			"advanced": 22,
			"expert": 7,
			"unrated": 6
		},
		"mix": {
			"easy": .16,
			"intermediate": .33,
			"advanced": .4,
			"expert": .08,
			"unrated": .03
		},
		"lifts": {
			"chair": 5,
			"carpet": 2
		},
		"longestRun": 959,
		"litRuns": 6,
		"site": "https://www.skigranitepeak.com/",
		"statusFeed": "none",
		"season": {
			"open": "12-05",
			"close": "03-20"
		},
		"price": {
			"currency": "USD",
			"season": "unknown",
			"sources": [],
			"checked": "2026-12-28"
		},
		"passes": ["Ikon"],
		"part": 14,
		"cams": "https://www.skigranitepeak.com/mountain-info/live-web-cams"
	},
	{
		"id": "schuss",
		"name": "Schuss Mountain",
		"prov": "MI",
		"town": "Custer",
		"region": "midwest",
		"lat": 44.94382,
		"lon": -85.13643,
		"baseLat": 44.93979,
		"baseLon": -85.13476,
		"top": 356,
		"base": 253,
		"runs": 36,
		"levels": {
			"easy": 13,
			"intermediate": 9,
			"advanced": 13,
			"expert": 1
		},
		"mix": {
			"easy": .38,
			"intermediate": .29,
			"advanced": .31,
			"expert": .02
		},
		"lifts": {
			"chair": 5,
			"surface": 2,
			"carpet": 1
		},
		"longestRun": 476,
		"litRuns": 0,
		"site": "https://www.shantycreek.com/",
		"statusFeed": "none",
		"season": {
			"open": "12-05",
			"close": "03-20"
		},
		"price": {
			"currency": "USD",
			"adult": 115,
			"season": "2026-27",
			"sources": ["https://www.shantycreek.com/ski/lift-tickets-season-passes/"],
			"checked": "2026-12-28",
			"weekday": 95,
			"child": 10
		},
		"passes": ["Indy"],
		"part": 14,
		"cams": "https://www.shantycreek.com/ski/conditions-cams/"
	},
	{
		"id": "boyne",
		"name": "Boyne Mountain",
		"prov": "MI",
		"town": null,
		"region": "midwest",
		"lat": 45.16342,
		"lon": -84.94094,
		"baseLat": 45.1624,
		"baseLon": -84.93306,
		"top": 351,
		"base": 218,
		"runs": 62,
		"levels": {
			"easy": 29,
			"intermediate": 17,
			"advanced": 14,
			"expert": 2
		},
		"mix": {
			"easy": .52,
			"intermediate": .22,
			"advanced": .23,
			"expert": .02
		},
		"lifts": {
			"chair": 9,
			"carpet": 1
		},
		"longestRun": 1581,
		"litRuns": 0,
		"site": "https://www.boynemountain.com/",
		"statusFeed": "none",
		"season": {
			"open": "12-05",
			"close": "03-20"
		},
		"price": {
			"currency": "USD",
			"season": "unknown",
			"sources": [],
			"checked": "2026-12-28"
		},
		"passes": ["Ikon"],
		"part": 14
	},
	{
		"id": "nubsnob",
		"name": "Nub's Nob",
		"prov": "MI",
		"town": "Pleasantview",
		"region": "midwest",
		"lat": 45.46536,
		"lon": -84.90319,
		"baseLat": 45.47214,
		"baseLon": -84.9035,
		"top": 403,
		"base": 280,
		"runs": 48,
		"levels": {
			"easy": 15,
			"intermediate": 20,
			"advanced": 8,
			"expert": 5
		},
		"mix": {
			"easy": .35,
			"intermediate": .47,
			"advanced": .14,
			"expert": .03
		},
		"lifts": {
			"chair": 8,
			"surface": 1
		},
		"longestRun": 997,
		"litRuns": 0,
		"site": "https://www.nubsnob.com/",
		"statusFeed": "none",
		"season": {
			"open": "12-05",
			"close": "03-20"
		},
		"price": {
			"currency": "USD",
			"adult": 120,
			"season": "2026-27",
			"sources": ["https://shop.nubsnob.com/tickets"],
			"checked": "2026-12-28",
			"weekday": 85,
			"child": 85
		},
		"passes": ["Indy"],
		"part": 14,
		"cams": "https://www.nubsnob.com/cam/"
	},
	{
		"id": "boynehighlands",
		"name": "The Highlands at Harbor Springs",
		"prov": "MI",
		"town": "Pleasantview",
		"region": "midwest",
		"lat": 45.47506,
		"lon": -84.94432,
		"baseLat": 45.47085,
		"baseLon": -84.93699,
		"top": 400,
		"base": 242,
		"runs": 54,
		"levels": {
			"easy": 19,
			"intermediate": 16,
			"advanced": 16,
			"expert": 2,
			"unrated": 1
		},
		"mix": {
			"easy": .46,
			"intermediate": .28,
			"advanced": .22,
			"expert": .03,
			"unrated": .02
		},
		"lifts": {
			"chair": 6,
			"carpet": 1
		},
		"longestRun": 1209,
		"litRuns": 1,
		"site": "https://www.highlandsharborsprings.com/",
		"statusFeed": "none",
		"season": {
			"open": "12-05",
			"close": "03-20"
		},
		"price": {
			"currency": "USD",
			"season": "unknown",
			"sources": [],
			"checked": "2026-12-28"
		},
		"passes": ["Ikon"],
		"part": 14
	},
	{
		"id": "norway",
		"name": "Norway Mountain",
		"prov": "MI",
		"town": "Norway",
		"region": "midwest",
		"lat": 45.79129,
		"lon": -87.86747,
		"baseLat": 45.79198,
		"baseLon": -87.86793,
		"top": 401,
		"base": 308,
		"runs": 17,
		"levels": {
			"easy": 6,
			"intermediate": 6,
			"advanced": 5
		},
		"mix": {
			"easy": .35,
			"intermediate": .36,
			"advanced": .29
		},
		"lifts": {
			"chair": 3,
			"surface": 2
		},
		"longestRun": 774,
		"litRuns": 0,
		"site": "https://www.norwaymountain.com/",
		"statusFeed": "none",
		"season": {
			"open": "12-05",
			"close": "03-20"
		},
		"price": {
			"currency": "USD",
			"season": "unknown",
			"sources": [],
			"checked": "2026-12-28"
		},
		"passes": ["Indy"],
		"part": 14
	},
	{
		"id": "pinehill",
		"name": "Pine Mountain",
		"prov": "MI",
		"town": "Breitung",
		"region": "midwest",
		"lat": 45.83688,
		"lon": -88.08581,
		"baseLat": 45.84009,
		"baseLon": -88.08762,
		"top": 463,
		"base": 352,
		"runs": 35,
		"levels": {
			"easy": 10,
			"intermediate": 12,
			"advanced": 4,
			"expert": 9
		},
		"mix": {
			"easy": .34,
			"intermediate": .32,
			"advanced": .12,
			"expert": .22
		},
		"lifts": {
			"chair": 3,
			"surface": 1
		},
		"longestRun": 876,
		"litRuns": 0,
		"site": "https://www.pinemountainresort.com/",
		"statusFeed": "none",
		"season": {
			"open": "12-05",
			"close": "03-20",
			"days": [
				0,
				4,
				5,
				6
			]
		},
		"price": {
			"currency": "USD",
			"season": "unknown",
			"sources": [],
			"checked": "2026-12-28"
		},
		"passes": ["Indy"],
		"part": 14
	},
	{
		"id": "brule",
		"name": "Ski Brule",
		"prov": "MI",
		"town": "Stambaugh",
		"region": "midwest",
		"lat": 46.02828,
		"lon": -88.70551,
		"baseLat": 46.02851,
		"baseLon": -88.70036,
		"top": 563,
		"base": 469,
		"runs": 17,
		"levels": {
			"easy": 4,
			"intermediate": 9,
			"advanced": 3,
			"expert": 1
		},
		"mix": {
			"easy": .28,
			"intermediate": .47,
			"advanced": .19,
			"expert": .06
		},
		"lifts": {
			"chair": 5,
			"surface": 7
		},
		"longestRun": 989,
		"litRuns": 3,
		"site": "https://skibrule.com/",
		"statusFeed": "none",
		"season": {
			"open": "12-05",
			"close": "03-20"
		},
		"price": {
			"currency": "USD",
			"adult": 79,
			"season": "2026-27",
			"sources": ["https://skibrule.com/rates-specials/tickets-passes/"],
			"checked": "2026-12-28",
			"child": 69
		},
		"passes": [],
		"part": 15
	},
	{
		"id": "whitecap",
		"name": "Whitecap Mountain",
		"prov": "WI",
		"town": "Anderson",
		"region": "midwest",
		"lat": 46.40412,
		"lon": -90.4033,
		"baseLat": 46.40864,
		"baseLon": -90.39585,
		"top": 542,
		"base": 442,
		"runs": 49,
		"levels": {
			"easy": 17,
			"intermediate": 13,
			"advanced": 12,
			"expert": 7
		},
		"mix": {
			"easy": .48,
			"intermediate": .25,
			"advanced": .21,
			"expert": .06
		},
		"lifts": {
			"chair": 5,
			"surface": 1
		},
		"longestRun": 1158,
		"litRuns": 0,
		"site": "https://whitecapresort.com/",
		"statusFeed": "none",
		"season": {
			"open": "12-05",
			"close": "03-20"
		},
		"price": {
			"currency": "USD",
			"season": "unknown",
			"sources": [],
			"checked": "2026-12-28"
		},
		"passes": ["Indy"],
		"part": 15
	},
	{
		"id": "blackriverbasin",
		"name": "Black River Basin",
		"prov": "MI",
		"town": "Bessemer",
		"region": "midwest",
		"lat": 46.50313,
		"lon": -90.00458,
		"baseLat": 46.5043,
		"baseLon": -90.00015,
		"top": 495,
		"base": 366,
		"runs": 21,
		"levels": {
			"easy": 5,
			"intermediate": 6,
			"advanced": 8,
			"unrated": 2
		},
		"mix": {
			"easy": .33,
			"intermediate": .28,
			"advanced": .28,
			"unrated": .12
		},
		"lifts": {
			"chair": 4,
			"surface": 1
		},
		"longestRun": 1083,
		"litRuns": 0,
		"site": "https://www.snowriver.com/",
		"statusFeed": "none",
		"season": {
			"open": "11-26",
			"close": "03-20"
		},
		"price": {
			"currency": "USD",
			"season": "unknown",
			"sources": [],
			"checked": "2026-12-28"
		},
		"passes": ["Ikon"],
		"part": 15,
		"cams": "https://www.snowriver.com/mountain-info/our-webcams"
	},
	{
		"id": "jacksoncreeksummit",
		"name": "Jackson Creek Summit",
		"prov": "MI",
		"town": "Wakefield",
		"region": "midwest",
		"lat": 46.5043,
		"lon": -89.97272,
		"baseLat": 46.50844,
		"baseLon": -89.97428,
		"top": 532,
		"base": 368,
		"runs": 32,
		"levels": {
			"easy": 7,
			"intermediate": 8,
			"advanced": 13,
			"expert": 4
		},
		"mix": {
			"easy": .22,
			"intermediate": .29,
			"advanced": .41,
			"expert": .07
		},
		"lifts": {
			"chair": 3,
			"surface": 2,
			"carpet": 1
		},
		"longestRun": 1059,
		"litRuns": 0,
		"site": "https://www.snowriver.com/",
		"statusFeed": "none",
		"season": {
			"open": "11-26",
			"close": "03-20"
		},
		"price": {
			"currency": "USD",
			"season": "unknown",
			"sources": [],
			"checked": "2026-12-28"
		},
		"passes": ["Ikon"],
		"part": 15,
		"cams": "https://www.snowriver.com/mountain-info/our-webcams"
	},
	{
		"id": "marquette",
		"name": "Marquette Mountain",
		"prov": "MI",
		"town": "Marquette",
		"region": "midwest",
		"lat": 46.50532,
		"lon": -87.41909,
		"baseLat": 46.50883,
		"baseLon": -87.41747,
		"top": 395,
		"base": 237,
		"runs": 24,
		"levels": {
			"easy": 5,
			"intermediate": 8,
			"advanced": 10,
			"unrated": 1
		},
		"mix": {
			"easy": .24,
			"intermediate": .34,
			"advanced": .34,
			"unrated": .08
		},
		"lifts": {
			"chair": 3,
			"surface": 1
		},
		"longestRun": 1259,
		"litRuns": 0,
		"site": "https://marquettemountain.com/",
		"statusFeed": "none",
		"season": {
			"open": "12-05",
			"close": "03-20"
		},
		"price": {
			"currency": "USD",
			"season": "unknown",
			"sources": [],
			"checked": "2026-12-28"
		},
		"passes": ["Indy"],
		"part": 15,
		"cams": "https://www.marquettemountain.com/winter/live-trail-camera/"
	},
	{
		"id": "bigpowderhorn",
		"name": "Big Powderhorn",
		"prov": "MI",
		"town": "Bessemer",
		"region": "midwest",
		"lat": 46.50609,
		"lon": -90.09305,
		"baseLat": 46.50991,
		"baseLon": -90.09565,
		"top": 498,
		"base": 371,
		"runs": 44,
		"levels": {
			"easy": 12,
			"intermediate": 17,
			"advanced": 14,
			"expert": 1
		},
		"mix": {
			"easy": .38,
			"intermediate": .39,
			"advanced": .22,
			"expert": .01
		},
		"lifts": {
			"chair": 9,
			"surface": 1
		},
		"longestRun": 733,
		"litRuns": 0,
		"site": "https://bigpowderhorn.net/",
		"statusFeed": "none",
		"season": {
			"open": "12-26",
			"close": "03-20",
			"set": true
		},
		"price": {
			"currency": "USD",
			"adult": 109,
			"season": "2026-27",
			"sources": ["https://bigpowderhorn.net/plan-your-stay/lift-tickets/"],
			"checked": "2026-12-28",
			"child": 65
		},
		"passes": ["Indy"],
		"part": 15,
		"cams": "https://bigpowderhorn.net/webcams/"
	},
	{
		"id": "porcupinemountainswint",
		"name": "Porcupine Mountains",
		"prov": "MI",
		"town": "Carp Lake",
		"region": "midwest",
		"lat": 46.81476,
		"lon": -89.65552,
		"baseLat": 46.81964,
		"baseLon": -89.65039,
		"top": 415,
		"base": 224,
		"runs": 21,
		"levels": {
			"easy": 4,
			"intermediate": 7,
			"advanced": 4,
			"expert": 6
		},
		"mix": {
			"easy": .34,
			"intermediate": .34,
			"advanced": .25,
			"expert": .07
		},
		"lifts": {
			"chair": 1,
			"surface": 2
		},
		"longestRun": 1864,
		"litRuns": 0,
		"site": "https://www.michigan.gov/skitheporkies",
		"statusFeed": "none",
		"season": {
			"open": "12-05",
			"close": "03-20"
		},
		"price": {
			"currency": "USD",
			"season": "unknown",
			"sources": [],
			"checked": "2026-12-28"
		},
		"passes": [],
		"part": 15
	},
	{
		"id": "montripley",
		"name": "Mont Ripley",
		"prov": "MI",
		"town": "Franklin",
		"region": "midwest",
		"lat": 47.1305,
		"lon": -88.5601,
		"baseLat": 47.12753,
		"baseLon": -88.55882,
		"top": 329,
		"base": 198,
		"runs": 31,
		"levels": {
			"easy": 6,
			"intermediate": 10,
			"advanced": 12,
			"expert": 3
		},
		"mix": {
			"easy": .23,
			"intermediate": .48,
			"advanced": .27,
			"expert": .02
		},
		"lifts": {
			"chair": 2,
			"surface": 2
		},
		"longestRun": 560,
		"litRuns": 27,
		"site": "https://www.mtu.edu/mont-ripley/",
		"statusFeed": "none",
		"season": {
			"open": "12-05",
			"close": "03-20"
		},
		"price": {
			"currency": "USD",
			"adult": 85,
			"season": "2026-27",
			"sources": ["https://www.mtu.edu/mont-ripley/tickets-passes/lift-tickets/"],
			"checked": "2026-12-28",
			"weekday": 75
		},
		"passes": [],
		"part": 15,
		"cams": "https://www.mtu.edu/webcams/ripley/index.html"
	},
	{
		"id": "bohemia",
		"name": "Mount Bohemia",
		"prov": "MI",
		"town": "Grant",
		"region": "midwest",
		"lat": 47.38991,
		"lon": -88.00888,
		"baseLat": 47.38587,
		"baseLon": -88.00836,
		"top": 443,
		"base": 198,
		"runs": 123,
		"levels": {
			"intermediate": 4,
			"advanced": 14,
			"expert": 105
		},
		"mix": {
			"intermediate": .09,
			"advanced": .17,
			"expert": .74
		},
		"lifts": { "chair": 2 },
		"longestRun": 1643,
		"litRuns": 6,
		"site": "https://www.mtbohemia.com/",
		"statusFeed": "none",
		"season": {
			"open": "12-05",
			"close": "03-20",
			"shut": "2026-12-28"
		},
		"price": {
			"currency": "USD",
			"adult": 107,
			"season": "2026-27",
			"sources": ["https://www.mtbohemia.com/tickets-passes/"],
			"checked": "2026-12-28"
		},
		"passes": [],
		"part": 15
	},
	{
		"id": "lutsenmountains",
		"name": "Lutsen Mountains",
		"prov": "MN",
		"town": "Lutsen",
		"region": "midwest",
		"lat": 47.65735,
		"lon": -90.7207,
		"baseLat": 47.6611,
		"baseLon": -90.7174,
		"top": 512,
		"base": 276,
		"runs": 92,
		"levels": {
			"easy": 4,
			"intermediate": 53,
			"advanced": 21,
			"expert": 14
		},
		"mix": {
			"easy": .04,
			"intermediate": .69,
			"advanced": .18,
			"expert": .09
		},
		"lifts": {
			"chair": 6,
			"gondola": 1,
			"carpet": 1
		},
		"longestRun": 1394,
		"litRuns": 0,
		"site": "https://www.lutsen.com/",
		"statusFeed": "none",
		"season": {
			"open": "12-05",
			"close": "03-20"
		},
		"price": {
			"currency": "USD",
			"season": "unknown",
			"sources": [],
			"checked": "2026-12-28"
		},
		"passes": ["Ikon"],
		"part": 15,
		"cams": "https://www.lutsen.com/mountain-info/our-webcam"
	},
	{
		"id": "lochlomond",
		"name": "Loch Lomond",
		"prov": "ON",
		"town": "Fort William Indian Reserve No. 52",
		"region": "east",
		"lat": 48.29266,
		"lon": -89.34614,
		"baseLat": 48.29499,
		"baseLon": -89.34562,
		"top": 430,
		"base": 251,
		"runs": 19,
		"levels": {
			"easy": 5,
			"intermediate": 7,
			"advanced": 4,
			"expert": 3
		},
		"mix": {
			"easy": .31,
			"intermediate": .26,
			"advanced": .23,
			"expert": .21
		},
		"lifts": { "chair": 3 },
		"longestRun": 869,
		"litRuns": 7,
		"site": "https://www.lochlomond.ca/",
		"statusFeed": "none",
		"season": {
			"open": "12-10",
			"close": "03-25"
		},
		"price": {
			"currency": "CAD",
			"season": "unknown",
			"sources": [],
			"checked": "2026-12-28"
		},
		"passes": ["Indy"],
		"lidar": 1,
		"part": 15
	},
	{
		"id": "baldyon",
		"name": "Mount Baldy",
		"prov": "ON",
		"town": "Shuniah",
		"region": "east",
		"lat": 48.52451,
		"lon": -89.12348,
		"baseLat": 48.52515,
		"baseLon": -89.12725,
		"top": 488,
		"base": 348,
		"runs": 10,
		"levels": {
			"easy": 3,
			"intermediate": 3,
			"advanced": 4
		},
		"mix": {
			"easy": .4,
			"intermediate": .25,
			"advanced": .35
		},
		"lifts": {
			"chair": 1,
			"surface": 1,
			"carpet": 1
		},
		"longestRun": 986,
		"litRuns": 0,
		"site": "https://www.skimountbaldy.ca",
		"statusFeed": "none",
		"season": {
			"open": "12-10",
			"close": "03-25"
		},
		"price": {
			"currency": "CAD",
			"season": "unknown",
			"sources": [],
			"checked": "2026-12-28"
		},
		"passes": ["Indy"],
		"lidar": 1,
		"part": 15
	},
	{
		"id": "cataloochee",
		"name": "Cataloochee",
		"prov": "NC",
		"town": null,
		"region": "appalachia",
		"lat": 35.55864,
		"lon": -83.08959,
		"baseLat": 35.56219,
		"baseLon": -83.08967,
		"top": 1582,
		"base": 1361,
		"runs": 16,
		"levels": {
			"easy": 7,
			"intermediate": 7,
			"advanced": 2
		},
		"mix": {
			"easy": .32,
			"intermediate": .55,
			"advanced": .13
		},
		"lifts": {
			"chair": 3,
			"carpet": 2
		},
		"longestRun": 435,
		"litRuns": 0,
		"site": "https://cataloochee.com/",
		"statusFeed": "none",
		"season": {
			"open": "12-12",
			"close": "03-15"
		},
		"price": {
			"currency": "USD",
			"season": "unknown",
			"sources": [],
			"checked": "2026-12-28"
		},
		"passes": ["Indy"],
		"part": 16,
		"cams": "https://cataloochee.com/the-mountain/webcams/"
	},
	{
		"id": "ober",
		"name": "Ober Gatlinburg",
		"prov": "TN",
		"town": "Gatlinburg",
		"region": "appalachia",
		"lat": 35.70648,
		"lon": -83.54307,
		"baseLat": 35.71199,
		"baseLon": -83.51845,
		"top": 978,
		"base": 807,
		"runs": 10,
		"levels": {
			"easy": 2,
			"intermediate": 6,
			"advanced": 2
		},
		"mix": {
			"easy": .17,
			"intermediate": .59,
			"advanced": .24
		},
		"lifts": {
			"chair": 4,
			"gondola": 1,
			"surface": 1,
			"carpet": 1
		},
		"longestRun": 405,
		"litRuns": 15,
		"site": "https://obermountain.com/",
		"statusFeed": "none",
		"season": {
			"open": "11-20",
			"close": "03-15"
		},
		"price": {
			"currency": "USD",
			"season": "unknown",
			"sources": [],
			"checked": "2026-12-28"
		},
		"passes": ["Indy"],
		"part": 16
	},
	{
		"id": "hatleypointe",
		"name": "Hatley Pointe",
		"prov": "NC",
		"town": null,
		"region": "appalachia",
		"lat": 35.95116,
		"lon": -82.50733,
		"baseLat": 35.95412,
		"baseLon": -82.50919,
		"top": 1398,
		"base": 1209,
		"runs": 24,
		"levels": {
			"easy": 7,
			"intermediate": 8,
			"advanced": 5,
			"expert": 3,
			"park": 1
		},
		"mix": {
			"easy": .32,
			"intermediate": .32,
			"advanced": .23,
			"expert": .05,
			"park": .09
		},
		"lifts": {
			"chair": 1,
			"surface": 1,
			"carpet": 2
		},
		"longestRun": 601,
		"litRuns": 0,
		"site": "https://hatleypointe.com/",
		"statusFeed": "none",
		"season": {
			"open": "12-12",
			"close": "03-15"
		},
		"price": {
			"currency": "USD",
			"adult": 110,
			"season": "2026-27",
			"sources": ["https://hatleypointe.com/blogs/hatley-pointe-lift-tickets-hours-rentals-for-26-27/"],
			"checked": "2026-12-28",
			"weekday": 72
		},
		"passes": ["Indy"],
		"part": 16,
		"cams": "https://hatleypointe.com/the-mountain/webcams/"
	},
	{
		"id": "sugar",
		"name": "Sugar",
		"prov": "NC",
		"town": "Sugar Mountain",
		"region": "appalachia",
		"lat": 36.12727,
		"lon": -81.86722,
		"baseLat": 36.13113,
		"baseLon": -81.85863,
		"top": 1594,
		"base": 1249,
		"runs": 21,
		"levels": {
			"easy": 7,
			"intermediate": 10,
			"advanced": 3,
			"expert": 1
		},
		"mix": {
			"easy": .26,
			"intermediate": .55,
			"advanced": .16,
			"expert": .03
		},
		"lifts": {
			"chair": 6,
			"surface": 1,
			"carpet": 1
		},
		"longestRun": 978,
		"litRuns": 0,
		"site": "https://skisugar.com/",
		"statusFeed": "none",
		"season": {
			"open": "12-12",
			"close": "03-15"
		},
		"price": {
			"currency": "USD",
			"adult": 104,
			"season": "2026-27",
			"sources": ["https://skisugar.com/tickets/"],
			"checked": "2026-12-28",
			"weekday": 65,
			"child": 76
		},
		"passes": [],
		"part": 16,
		"cams": "https://skisugar.com/cams/"
	},
	{
		"id": "beech",
		"name": "Beech",
		"prov": "NC",
		"town": "Beech Mountain",
		"region": "appalachia",
		"lat": 36.19065,
		"lon": -81.88262,
		"baseLat": 36.19373,
		"baseLon": -81.8775,
		"top": 1659,
		"base": 1427,
		"runs": 10,
		"levels": {
			"easy": 3,
			"intermediate": 5,
			"advanced": 2
		},
		"mix": {
			"easy": .16,
			"intermediate": .54,
			"advanced": .3
		},
		"lifts": {
			"chair": 6,
			"carpet": 2
		},
		"longestRun": 969,
		"litRuns": 0,
		"site": "https://www.beechmountainresort.com/",
		"statusFeed": "none",
		"season": {
			"open": "12-12",
			"close": "03-15"
		},
		"price": {
			"currency": "USD",
			"season": "unknown",
			"sources": [],
			"checked": "2026-12-28"
		},
		"passes": [],
		"part": 16,
		"cams": "https://www.beechmountainresort.com/mountain/webcams/"
	},
	{
		"id": "winterplace",
		"name": "Winterplace",
		"prov": "WV",
		"town": null,
		"region": "appalachia",
		"lat": 37.59575,
		"lon": -81.11769,
		"baseLat": 37.59924,
		"baseLon": -81.12178,
		"top": 1080,
		"base": 924,
		"runs": 27,
		"levels": {
			"easy": 14,
			"intermediate": 7,
			"advanced": 6
		},
		"mix": {
			"easy": .44,
			"intermediate": .36,
			"advanced": .21
		},
		"lifts": {
			"chair": 7,
			"carpet": 3
		},
		"longestRun": 1023,
		"litRuns": 29,
		"site": "https://www.winterplace.com/",
		"statusFeed": "none",
		"season": {
			"open": "12-19",
			"close": "03-15",
			"set": true
		},
		"price": {
			"currency": "USD",
			"adult": 89,
			"season": "2026-27",
			"sources": ["https://winterplace.com/tickets-passes/lift-tickets"],
			"checked": "2026-12-28",
			"weekday": 60,
			"child": 62
		},
		"passes": ["Indy"],
		"part": 16,
		"cams": "https://winterplace.com/mountain/resort-cam"
	},
	{
		"id": "wintergreen",
		"name": "Wintergreen",
		"prov": "VA",
		"town": "Wintergreen",
		"region": "appalachia",
		"lat": 37.91767,
		"lon": -78.94007,
		"baseLat": 37.91627,
		"baseLon": -78.94099,
		"top": 1066,
		"base": 765,
		"runs": 24,
		"levels": {
			"easy": 8,
			"intermediate": 4,
			"advanced": 9,
			"expert": 2,
			"unrated": 1
		},
		"mix": {
			"easy": .29,
			"intermediate": .21,
			"advanced": .35,
			"expert": .14
		},
		"lifts": {
			"chair": 5,
			"carpet": 4
		},
		"longestRun": 1075,
		"litRuns": 18,
		"site": "https://www.wintergreenresort.com",
		"statusFeed": "none",
		"season": {
			"open": "12-19",
			"close": "03-15",
			"set": true
		},
		"price": {
			"currency": "USD",
			"season": "unknown",
			"sources": [],
			"checked": "2026-12-28"
		},
		"passes": ["Indy"],
		"part": 16,
		"cams": "https://www.wintergreenresort.com/mountain-report-cams/#mountain_cams"
	},
	{
		"id": "homestead",
		"name": "The Homestead",
		"prov": "VA",
		"town": "Hot Springs",
		"region": "appalachia",
		"lat": 37.99453,
		"lon": -79.81982,
		"baseLat": 37.99666,
		"baseLon": -79.82438,
		"top": 929,
		"base": 756,
		"runs": 10,
		"levels": {
			"easy": 3,
			"intermediate": 5,
			"expert": 2
		},
		"mix": {
			"easy": .36,
			"intermediate": .51,
			"expert": .13
		},
		"lifts": {
			"chair": 1,
			"carpet": 1
		},
		"longestRun": 638,
		"litRuns": 0,
		"site": "https://www.omnihotels.com/hotels/homestead-virginia/things-to-do/ski",
		"statusFeed": "none",
		"season": {
			"open": "12-12",
			"close": "03-15"
		},
		"price": {
			"currency": "USD",
			"season": "unknown",
			"sources": [],
			"checked": "2026-12-28"
		},
		"passes": [],
		"part": 16
	},
	{
		"id": "massanutten",
		"name": "Massanutten",
		"prov": "VA",
		"town": "Massanutten",
		"region": "appalachia",
		"lat": 38.39849,
		"lon": -78.76025,
		"baseLat": 38.40447,
		"baseLon": -78.7519,
		"top": 863,
		"base": 538,
		"runs": 21,
		"levels": {
			"easy": 7,
			"intermediate": 8,
			"advanced": 5,
			"expert": 1
		},
		"mix": {
			"easy": .2,
			"intermediate": .47,
			"advanced": .26,
			"expert": .06
		},
		"lifts": {
			"chair": 4,
			"surface": 1,
			"carpet": 4
		},
		"longestRun": 1461,
		"litRuns": 4,
		"site": "https://www.massresort.com/",
		"statusFeed": "none",
		"season": {
			"open": "12-19",
			"close": "03-15",
			"set": true
		},
		"price": {
			"currency": "USD",
			"adult": 99,
			"season": "2026-27",
			"sources": ["https://www.massresort.com/snow-sports/hours-rates/"],
			"checked": "2026-12-28",
			"weekday": 67
		},
		"passes": ["Indy"],
		"part": 16,
		"cams": "https://www.massresort.com/snow-sports/conditions-webcams/"
	},
	{
		"id": "snowshoe",
		"name": "Snowshoe Mountain",
		"prov": "WV",
		"town": null,
		"region": "appalachia",
		"lat": 38.42464,
		"lon": -80.00008,
		"baseLat": 38.42347,
		"baseLon": -80.01598,
		"top": 1468,
		"base": 996,
		"runs": 59,
		"levels": {
			"easy": 24,
			"intermediate": 20,
			"advanced": 14,
			"expert": 1
		},
		"mix": {
			"easy": .4,
			"intermediate": .26,
			"advanced": .31,
			"expert": .04
		},
		"lifts": {
			"chair": 11,
			"carpet": 2
		},
		"longestRun": 1972,
		"litRuns": 16,
		"site": "https://www.snowshoemtn.com/",
		"statusFeed": "runs",
		"season": {
			"open": "12-12",
			"close": "03-15"
		},
		"price": {
			"currency": "USD",
			"season": "unknown",
			"sources": [],
			"checked": "2026-12-28"
		},
		"passes": ["Ikon"],
		"part": 16
	},
	{
		"id": "bryce",
		"name": "Bryce",
		"prov": "VA",
		"town": "Basye",
		"region": "appalachia",
		"lat": 38.81313,
		"lon": -78.76587,
		"baseLat": 38.81709,
		"baseLon": -78.76673,
		"top": 515,
		"base": 383,
		"runs": 12,
		"levels": {
			"easy": 4,
			"intermediate": 6,
			"advanced": 2
		},
		"mix": {
			"easy": .36,
			"intermediate": .55,
			"advanced": .1
		},
		"lifts": {
			"chair": 3,
			"carpet": 3
		},
		"longestRun": 807,
		"litRuns": 0,
		"site": "https://bryceresort.com/",
		"statusFeed": "none",
		"season": {
			"open": "12-19",
			"close": "03-15"
		},
		"price": {
			"currency": "USD",
			"adult": 117,
			"season": "2026-27",
			"sources": ["https://bryceresort.com/winter/ski-and-snowboard"],
			"checked": "2026-12-28",
			"weekday": 75
		},
		"passes": ["Indy"],
		"part": 16
	},
	{
		"id": "canaanvalleywv",
		"name": "Canaan Valley",
		"prov": "WV",
		"town": null,
		"region": "appalachia",
		"lat": 39.00409,
		"lon": -79.43591,
		"baseLat": 39.00731,
		"baseLon": -79.43721,
		"top": 1303,
		"base": 1047,
		"runs": 22,
		"levels": {
			"easy": 6,
			"intermediate": 8,
			"advanced": 7,
			"expert": 1
		},
		"mix": {
			"easy": .36,
			"intermediate": .28,
			"advanced": .33,
			"expert": .03
		},
		"lifts": { "chair": 3 },
		"longestRun": 1287,
		"litRuns": 0,
		"site": "https://www.canaanresort.com/",
		"statusFeed": "none",
		"season": {
			"open": "12-26",
			"close": "03-15",
			"set": true
		},
		"price": {
			"currency": "USD",
			"season": "unknown",
			"sources": [],
			"checked": "2026-12-28"
		},
		"passes": ["Indy"],
		"part": 17,
		"cams": "https://www.canaanresort.com/resort-webcam"
	},
	{
		"id": "timberline",
		"name": "Timberline Mountain",
		"prov": "WV",
		"town": null,
		"region": "appalachia",
		"lat": 39.03735,
		"lon": -79.39476,
		"baseLat": 39.04251,
		"baseLon": -79.40039,
		"top": 1297,
		"base": 1002,
		"runs": 23,
		"levels": {
			"easy": 10,
			"intermediate": 6,
			"advanced": 4,
			"expert": 3
		},
		"mix": {
			"easy": .38,
			"intermediate": .33,
			"advanced": .14,
			"expert": .14
		},
		"lifts": {
			"chair": 2,
			"surface": 1,
			"carpet": 1
		},
		"longestRun": 1427,
		"litRuns": 11,
		"site": "https://timberlinemountain.com",
		"statusFeed": "none",
		"season": {
			"open": "12-19",
			"close": "03-15",
			"set": true
		},
		"price": {
			"currency": "USD",
			"adult": 114,
			"season": "2026-27",
			"sources": ["https://timberlinemountain.com/lift-tickets/"],
			"checked": "2026-12-28",
			"child": 79
		},
		"passes": [],
		"part": 17,
		"cams": "https://timberlinemountain.com/snow-cams/"
	},
	{
		"id": "wisp",
		"name": "Wisp",
		"prov": "MD",
		"town": null,
		"region": "appalachia",
		"lat": 39.55154,
		"lon": -79.37385,
		"baseLat": 39.55685,
		"baseLon": -79.36434,
		"top": 944,
		"base": 750,
		"runs": 32,
		"levels": {
			"easy": 9,
			"intermediate": 14,
			"advanced": 9
		},
		"mix": {
			"easy": .39,
			"intermediate": .37,
			"advanced": .24
		},
		"lifts": {
			"chair": 7,
			"surface": 1,
			"carpet": 4
		},
		"longestRun": 1245,
		"litRuns": 0,
		"site": "https://www.wispresort.com/",
		"statusFeed": "none",
		"season": {
			"open": "12-12",
			"close": "03-15"
		},
		"price": {
			"currency": "USD",
			"season": "unknown",
			"sources": [],
			"checked": "2026-12-28"
		},
		"passes": ["Indy"],
		"part": 17,
		"cams": "https://www.wispresort.com/mountain-report-cams/#mountain_cams"
	},
	{
		"id": "sevensprings",
		"name": "Seven Springs",
		"prov": "PA",
		"town": "Seven Springs",
		"region": "appalachia",
		"lat": 40.02279,
		"lon": -79.30305,
		"baseLat": 40.02154,
		"baseLon": -79.29627,
		"top": 912,
		"base": 688,
		"runs": 48,
		"levels": {
			"easy": 21,
			"intermediate": 15,
			"advanced": 6,
			"expert": 6
		},
		"mix": {
			"easy": .47,
			"intermediate": .28,
			"advanced": .19,
			"expert": .06
		},
		"lifts": {
			"chair": 10,
			"surface": 1,
			"carpet": 5
		},
		"longestRun": 1925,
		"litRuns": 0,
		"site": "https://www.7springs.com/",
		"statusFeed": "none",
		"season": {
			"open": "12-26",
			"close": "03-15",
			"set": true
		},
		"price": {
			"currency": "USD",
			"season": "unknown",
			"sources": [],
			"checked": "2026-12-28"
		},
		"passes": ["Epic"],
		"part": 17
	},
	{
		"id": "hiddenvalley",
		"name": "Hidden Valley",
		"prov": "PA",
		"town": "Donegal",
		"region": "appalachia",
		"lat": 40.05706,
		"lon": -79.25292,
		"baseLat": 40.05773,
		"baseLon": -79.25691,
		"top": 880,
		"base": 733,
		"runs": 31,
		"levels": {
			"easy": 8,
			"intermediate": 14,
			"advanced": 9
		},
		"mix": {
			"easy": .34,
			"intermediate": .4,
			"advanced": .26
		},
		"lifts": {
			"chair": 4,
			"surface": 1,
			"carpet": 2
		},
		"longestRun": 1076,
		"litRuns": 0,
		"site": "https://www.hiddenvalleyresort.com/",
		"statusFeed": "none",
		"season": {
			"open": "12-26",
			"close": "03-15",
			"set": true
		},
		"price": {
			"currency": "USD",
			"season": "unknown",
			"sources": [],
			"checked": "2026-12-28"
		},
		"passes": ["Epic"],
		"part": 17
	},
	{
		"id": "laurel",
		"name": "Laurel Mountain",
		"prov": "PA",
		"town": "Ligonier",
		"region": "appalachia",
		"lat": 40.16691,
		"lon": -79.1693,
		"baseLat": 40.16985,
		"baseLon": -79.16789,
		"top": 840,
		"base": 612,
		"runs": 21,
		"levels": {
			"easy": 10,
			"intermediate": 6,
			"advanced": 2,
			"expert": 3
		},
		"mix": {
			"easy": .43,
			"intermediate": .34,
			"advanced": .05,
			"expert": .18
		},
		"lifts": {
			"chair": 1,
			"surface": 1
		},
		"longestRun": 1126,
		"litRuns": 12,
		"site": "https://www.laurelmountainski.com/",
		"statusFeed": "none",
		"season": {
			"open": "12-12",
			"close": "03-15",
			"shut": "2026-12-28"
		},
		"price": {
			"currency": "USD",
			"season": "unknown",
			"sources": [],
			"checked": "2026-12-28"
		},
		"passes": ["Epic"],
		"part": 17
	},
	{
		"id": "blueknob",
		"name": "Blue Knob",
		"prov": "PA",
		"town": null,
		"region": "appalachia",
		"lat": 40.29383,
		"lon": -78.55801,
		"baseLat": 40.29899,
		"baseLon": -78.55429,
		"top": 959,
		"base": 654,
		"runs": 33,
		"levels": {
			"easy": 5,
			"intermediate": 14,
			"advanced": 8,
			"expert": 5,
			"unrated": 1
		},
		"mix": {
			"easy": .22,
			"intermediate": .34,
			"advanced": .33,
			"expert": .11
		},
		"lifts": {
			"chair": 4,
			"carpet": 1
		},
		"longestRun": 1030,
		"litRuns": 28,
		"site": "https://www.blueknob.com/",
		"statusFeed": "none",
		"season": {
			"open": "12-12",
			"close": "03-15",
			"shut": "2026-12-28"
		},
		"price": {
			"currency": "USD",
			"season": "unknown",
			"sources": [],
			"checked": "2026-12-28"
		},
		"passes": ["Indy"],
		"part": 17
	},
	{
		"id": "pleasantedinboro",
		"name": "Mount Pleasant of Edinboro",
		"prov": "PA",
		"town": "Washington",
		"region": "appalachia",
		"lat": 41.85107,
		"lon": -80.07486,
		"baseLat": 41.85079,
		"baseLon": -80.07072,
		"top": 451,
		"base": 365,
		"runs": 15,
		"levels": {
			"easy": 5,
			"intermediate": 4,
			"advanced": 6
		},
		"mix": {
			"easy": .31,
			"intermediate": .26,
			"advanced": .43
		},
		"lifts": {
			"chair": 1,
			"surface": 2,
			"carpet": 1
		},
		"longestRun": 633,
		"litRuns": 12,
		"site": "https://www.skimountpleasant.com/",
		"statusFeed": "none",
		"season": {
			"open": "12-12",
			"close": "03-15",
			"shut": "2026-12-28"
		},
		"price": {
			"currency": "USD",
			"adult": 53,
			"season": "2026-27",
			"sources": ["https://www.skimountpleasant.com/pricing"],
			"checked": "2026-12-28"
		},
		"passes": [],
		"part": 17,
		"cams": "https://www.skimountpleasant.com/live-webcam"
	},
	{
		"id": "peeknpeak",
		"name": "Peek'n Peak",
		"prov": "NY",
		"town": null,
		"region": "east",
		"lat": 42.06368,
		"lon": -79.7406,
		"baseLat": 42.06378,
		"baseLon": -79.73658,
		"top": 535,
		"base": 430,
		"runs": 25,
		"levels": {
			"easy": 3,
			"intermediate": 15,
			"advanced": 6,
			"unrated": 1
		},
		"mix": {
			"easy": .15,
			"intermediate": .62,
			"advanced": .22,
			"unrated": .02
		},
		"lifts": {
			"chair": 8,
			"carpet": 1
		},
		"longestRun": 680,
		"litRuns": 15,
		"site": "https://pknpk.com/",
		"statusFeed": "none",
		"season": {
			"open": "12-01",
			"close": "04-01"
		},
		"price": {
			"currency": "USD",
			"season": "unknown",
			"sources": [],
			"checked": "2026-12-28"
		},
		"passes": ["Indy"],
		"part": 17
	},
	{
		"id": "holidayvalley",
		"name": "Holiday Valley",
		"prov": "NY",
		"town": "Ellicottville",
		"region": "east",
		"lat": 42.25755,
		"lon": -78.67703,
		"baseLat": 42.26165,
		"baseLon": -78.66693,
		"top": 708,
		"base": 467,
		"runs": 72,
		"levels": {
			"easy": 27,
			"intermediate": 21,
			"advanced": 22,
			"expert": 1,
			"unrated": 1
		},
		"mix": {
			"easy": .4,
			"intermediate": .34,
			"advanced": .24,
			"unrated": .01
		},
		"lifts": {
			"chair": 11,
			"surface": 1,
			"carpet": 1
		},
		"longestRun": 1332,
		"litRuns": 31,
		"site": "https://www.holidayvalley.com/",
		"statusFeed": "none",
		"season": {
			"open": "12-01",
			"close": "04-01"
		},
		"price": {
			"currency": "USD",
			"adult": 120,
			"season": "2026-27",
			"sources": ["https://www.holidayvalley.com/lift-tickets/"],
			"checked": "2026-12-28",
			"weekday": 100
		},
		"passes": [],
		"part": 17,
		"cams": "https://www.holidayvalley.com/webcams/"
	},
	{
		"id": "holimont",
		"name": "Holimont",
		"prov": "NY",
		"town": "Ellicottville",
		"region": "east",
		"lat": 42.26972,
		"lon": -78.68621,
		"baseLat": 42.27292,
		"baseLon": -78.68835,
		"top": 688,
		"base": 484,
		"runs": 41,
		"levels": {
			"easy": 13,
			"intermediate": 11,
			"advanced": 16,
			"unrated": 1
		},
		"mix": {
			"easy": .34,
			"intermediate": .27,
			"advanced": .38,
			"unrated": .01
		},
		"lifts": { "chair": 6 },
		"longestRun": 830,
		"litRuns": 0,
		"site": "https://holimont.com/",
		"statusFeed": "none",
		"season": {
			"open": "01-04",
			"close": "04-01",
			"set": true,
			"days": [
				1,
				2,
				3,
				4,
				5
			]
		},
		"price": {
			"currency": "USD",
			"season": "unknown",
			"sources": [],
			"checked": "2026-12-28"
		},
		"passes": [],
		"part": 17,
		"cams": "https://holimont.com/slope-report/#snow-camera"
	},
	{
		"id": "kissingbridge",
		"name": "Kissing Bridge",
		"prov": "NY",
		"town": null,
		"region": "east",
		"lat": 42.59977,
		"lon": -78.65849,
		"baseLat": 42.60805,
		"baseLon": -78.65542,
		"top": 533,
		"base": 376,
		"runs": 35,
		"levels": {
			"easy": 9,
			"intermediate": 13,
			"advanced": 11,
			"expert": 1,
			"unrated": 1
		},
		"mix": {
			"easy": .28,
			"intermediate": .38,
			"advanced": .3,
			"expert": .02,
			"unrated": .03
		},
		"lifts": {
			"chair": 6,
			"surface": 1,
			"carpet": 1
		},
		"longestRun": 980,
		"litRuns": 0,
		"site": "https://www.kissingbridge.com/",
		"statusFeed": "none",
		"season": {
			"open": "12-01",
			"close": "04-01"
		},
		"price": {
			"currency": "USD",
			"adult": 99,
			"season": "unknown",
			"sources": ["https://www.kissingbridge.com/visit/tickets-passes"],
			"checked": "2026-12-28",
			"weekday": 80
		},
		"passes": [],
		"part": 17,
		"cams": "https://www.kissingbridge.com/on-the-slopes/mountain-cams"
	},
	{
		"id": "whitetail",
		"name": "Whitetail",
		"prov": "PA",
		"town": "Montgomery",
		"region": "appalachia",
		"lat": 39.74411,
		"lon": -77.93697,
		"baseLat": 39.73992,
		"baseLon": -77.93226,
		"top": 543,
		"base": 261,
		"runs": 23,
		"levels": {
			"easy": 6,
			"intermediate": 10,
			"advanced": 3,
			"expert": 4
		},
		"mix": {
			"easy": .23,
			"intermediate": .5,
			"advanced": .16,
			"expert": .11
		},
		"lifts": {
			"chair": 5,
			"carpet": 3
		},
		"longestRun": 1021,
		"litRuns": 0,
		"site": "https://www.skiwhitetail.com/",
		"statusFeed": "none",
		"season": {
			"open": "12-12",
			"close": "03-15",
			"shut": "2026-12-28"
		},
		"price": {
			"currency": "USD",
			"season": "unknown",
			"sources": [],
			"checked": "2026-12-28"
		},
		"passes": ["Epic"],
		"part": 18
	},
	{
		"id": "swain",
		"name": "Swain",
		"prov": "NY",
		"town": "Grove",
		"region": "east",
		"lat": 42.47288,
		"lon": -77.8561,
		"baseLat": 42.47657,
		"baseLon": -77.85341,
		"top": 568,
		"base": 402,
		"runs": 35,
		"levels": {
			"easy": 11,
			"intermediate": 13,
			"advanced": 11
		},
		"mix": {
			"easy": .4,
			"intermediate": .28,
			"advanced": .32
		},
		"lifts": {
			"chair": 4,
			"carpet": 1
		},
		"longestRun": 1125,
		"litRuns": 0,
		"site": "https://www.swain.com/",
		"statusFeed": "none",
		"season": {
			"open": "12-01",
			"close": "04-01"
		},
		"price": {
			"currency": "USD",
			"adult": 84,
			"season": "2026-27",
			"sources": ["https://swain.com/tickets-and-rentals/"],
			"checked": "2026-12-28",
			"weekday": 65,
			"child": 72
		},
		"passes": ["Indy"],
		"part": 18
	},
	{
		"id": "tussey",
		"name": "Tussey Mountain",
		"prov": "PA",
		"town": "Harris",
		"region": "appalachia",
		"lat": 40.7681,
		"lon": -77.75079,
		"baseLat": 40.77078,
		"baseLon": -77.75411,
		"top": 551,
		"base": 417,
		"runs": 14,
		"levels": {
			"easy": 3,
			"intermediate": 8,
			"advanced": 3
		},
		"mix": {
			"easy": .35,
			"intermediate": .53,
			"advanced": .1,
			"unrated": .01
		},
		"lifts": {
			"chair": 2,
			"surface": 2
		},
		"longestRun": 727,
		"litRuns": 20,
		"site": "https://tusseymountain.com/",
		"statusFeed": "none",
		"season": {
			"open": "12-12",
			"close": "03-15",
			"shut": "2026-12-28"
		},
		"price": {
			"currency": "USD",
			"adult": 49,
			"season": "unknown",
			"sources": ["https://tusseymountain.com/lift-tickets"],
			"checked": "2026-12-28",
			"weekday": 44
		},
		"passes": ["Indy"],
		"part": 18,
		"cams": "https://tusseymountain.com/live-cam"
	},
	{
		"id": "liberty",
		"name": "Liberty",
		"prov": "PA",
		"town": "Carroll Valley",
		"region": "appalachia",
		"lat": 39.75962,
		"lon": -77.36851,
		"baseLat": 39.76232,
		"baseLon": -77.37487,
		"top": 354,
		"base": 178,
		"runs": 20,
		"levels": {
			"easy": 7,
			"intermediate": 8,
			"advanced": 2,
			"expert": 3
		},
		"mix": {
			"easy": .44,
			"intermediate": .35,
			"advanced": .14,
			"expert": .06
		},
		"lifts": {
			"chair": 5,
			"carpet": 3
		},
		"longestRun": 991,
		"litRuns": 0,
		"site": "https://www.libertymountainresort.com/",
		"statusFeed": "none",
		"season": {
			"open": "12-12",
			"close": "03-15",
			"shut": "2026-12-28"
		},
		"price": {
			"currency": "USD",
			"season": "unknown",
			"sources": [],
			"checked": "2026-12-28"
		},
		"passes": ["Epic"],
		"part": 18
	},
	{
		"id": "sawmillfamily",
		"name": "Ski Sawmill",
		"prov": "PA",
		"town": "Pine",
		"region": "appalachia",
		"lat": 41.51627,
		"lon": -77.29024,
		"baseLat": 41.51859,
		"baseLon": -77.29132,
		"top": 620,
		"base": 512,
		"runs": 11,
		"levels": {
			"easy": 4,
			"intermediate": 3,
			"advanced": 4
		},
		"mix": {
			"easy": .22,
			"intermediate": .43,
			"advanced": .35
		},
		"lifts": {
			"chair": 2,
			"surface": 2,
			"carpet": 1
		},
		"longestRun": 499,
		"litRuns": 0,
		"site": "https://skisawmill.com/",
		"statusFeed": "none",
		"season": {
			"open": "12-12",
			"close": "03-31",
			"shut": "2026-12-28"
		},
		"price": {
			"currency": "USD",
			"season": "unknown",
			"sources": [],
			"checked": "2026-12-28"
		},
		"passes": ["Indy"],
		"part": 18,
		"cams": "https://skisawmill.com/webcams/"
	},
	{
		"id": "roundtop",
		"name": "Roundtop",
		"prov": "PA",
		"town": "Warrington",
		"region": "appalachia",
		"lat": 40.10634,
		"lon": -76.92598,
		"baseLat": 40.10957,
		"baseLon": -76.92659,
		"top": 410,
		"base": 234,
		"runs": 22,
		"levels": {
			"easy": 4,
			"intermediate": 8,
			"advanced": 8,
			"expert": 2
		},
		"mix": {
			"easy": .25,
			"intermediate": .39,
			"advanced": .27,
			"expert": .07,
			"unrated": .01
		},
		"lifts": {
			"chair": 5,
			"surface": 1,
			"carpet": 3
		},
		"longestRun": 669,
		"litRuns": 0,
		"site": "https://www.skiroundtop.com/",
		"statusFeed": "none",
		"season": {
			"open": "12-12",
			"close": "03-15",
			"shut": "2026-12-28"
		},
		"price": {
			"currency": "USD",
			"season": "unknown",
			"sources": [],
			"checked": "2026-12-28"
		},
		"passes": ["Epic"],
		"part": 18
	},
	{
		"id": "greekpeak",
		"name": "Greek Peak",
		"prov": "NY",
		"town": "Virgil",
		"region": "east",
		"lat": 42.50193,
		"lon": -76.13855,
		"baseLat": 42.50745,
		"baseLon": -76.14313,
		"top": 636,
		"base": 384,
		"runs": 54,
		"levels": {
			"easy": 19,
			"intermediate": 17,
			"advanced": 13,
			"expert": 5
		},
		"mix": {
			"easy": .34,
			"intermediate": .27,
			"advanced": .26,
			"expert": .13
		},
		"lifts": {
			"chair": 6,
			"carpet": 2
		},
		"longestRun": 1118,
		"litRuns": 27,
		"site": "https://greekpeakmtnresort.com/",
		"statusFeed": "none",
		"season": {
			"open": "12-01",
			"close": "04-01"
		},
		"price": {
			"currency": "USD",
			"season": "unknown",
			"sources": [],
			"checked": "2026-12-28"
		},
		"passes": ["Indy"],
		"part": 18
	},
	{
		"id": "montage",
		"name": "Montage Mountain",
		"prov": "PA",
		"town": "Scranton",
		"region": "appalachia",
		"lat": 41.35326,
		"lon": -75.65953,
		"baseLat": 41.35806,
		"baseLon": -75.66577,
		"top": 591,
		"base": 286,
		"runs": 25,
		"levels": {
			"easy": 8,
			"intermediate": 9,
			"advanced": 5,
			"expert": 3
		},
		"mix": {
			"easy": .26,
			"intermediate": .4,
			"advanced": .19,
			"expert": .15
		},
		"lifts": {
			"chair": 5,
			"carpet": 1
		},
		"longestRun": 898,
		"litRuns": 49,
		"site": "https://montagemountainresorts.com/",
		"statusFeed": "none",
		"season": {
			"open": "12-12",
			"close": "03-15",
			"shut": "2026-12-28"
		},
		"price": {
			"currency": "USD",
			"adult": 93,
			"season": "unknown",
			"sources": ["https://www.montagemountainresorts.com/dailyrates/"],
			"checked": "2026-12-28",
			"weekday": 45,
			"child": 39
		},
		"passes": ["Indy"],
		"part": 18,
		"cams": "https://www.montagemountainresorts.com/live-cams/"
	},
	{
		"id": "jackfrost",
		"name": "Jack Frost",
		"prov": "PA",
		"town": "Kidder",
		"region": "appalachia",
		"lat": 41.11077,
		"lon": -75.65163,
		"baseLat": 41.11412,
		"baseLon": -75.6502,
		"top": 603,
		"base": 444,
		"runs": 21,
		"levels": {
			"easy": 5,
			"intermediate": 8,
			"advanced": 8
		},
		"mix": {
			"easy": .1,
			"intermediate": .53,
			"advanced": .37
		},
		"lifts": {
			"chair": 6,
			"carpet": 1
		},
		"longestRun": 782,
		"litRuns": 0,
		"site": "https://jfbb.com",
		"statusFeed": "none",
		"season": {
			"open": "12-12",
			"close": "03-15"
		},
		"price": {
			"currency": "USD",
			"season": "unknown",
			"sources": [],
			"checked": "2026-12-28"
		},
		"passes": ["Epic"],
		"part": 18
	},
	{
		"id": "bearcreekslopes",
		"name": "Bear Creek",
		"prov": "PA",
		"town": null,
		"region": "appalachia",
		"lat": 40.47463,
		"lon": -75.62982,
		"baseLat": 40.47728,
		"baseLon": -75.62696,
		"top": 350,
		"base": 207,
		"runs": 20,
		"levels": {
			"easy": 10,
			"intermediate": 6,
			"advanced": 4
		},
		"mix": {
			"easy": .54,
			"intermediate": .33,
			"advanced": .13
		},
		"lifts": {
			"chair": 4,
			"surface": 2
		},
		"longestRun": 1168,
		"litRuns": 0,
		"site": "https://www.bcmountainresort.com/",
		"statusFeed": "none",
		"season": {
			"open": "12-12",
			"close": "03-15",
			"shut": "2026-12-28"
		},
		"price": {
			"currency": "USD",
			"adult": 72,
			"season": "2026-27",
			"sources": ["https://www.bcmountainresort.com/activities/ski-snowboarding/lift-tickets-packages/"],
			"checked": "2026-12-28",
			"weekday": 55,
			"child": 67
		},
		"passes": ["Indy"],
		"part": 18,
		"cams": "https://www.bcmountainresort.com/activities/ski-snowboarding/mountain-webcam/"
	},
	{
		"id": "bigboulder",
		"name": "Big Boulder",
		"prov": "PA",
		"town": "Kidder",
		"region": "appalachia",
		"lat": 41.04729,
		"lon": -75.60153,
		"baseLat": 41.04993,
		"baseLon": -75.60032,
		"top": 662,
		"base": 548,
		"runs": 18,
		"levels": {
			"easy": 6,
			"intermediate": 5,
			"advanced": 7
		},
		"mix": {
			"easy": .27,
			"intermediate": .32,
			"advanced": .41
		},
		"lifts": {
			"chair": 4,
			"carpet": 3
		},
		"longestRun": 746,
		"litRuns": 0,
		"site": "https://jfbb.com/",
		"statusFeed": "none",
		"season": {
			"open": "12-12",
			"close": "03-15"
		},
		"price": {
			"currency": "USD",
			"season": "unknown",
			"sources": [],
			"checked": "2026-12-28"
		},
		"passes": ["Epic"],
		"part": 18
	},
	{
		"id": "elk",
		"name": "Elk Mountain",
		"prov": "PA",
		"town": null,
		"region": "appalachia",
		"lat": 41.71853,
		"lon": -75.55878,
		"baseLat": 41.72355,
		"baseLon": -75.55423,
		"top": 812,
		"base": 534,
		"runs": 32,
		"levels": {
			"easy": 6,
			"intermediate": 12,
			"advanced": 13,
			"expert": 1
		},
		"mix": {
			"easy": .25,
			"intermediate": .38,
			"advanced": .37
		},
		"lifts": {
			"chair": 6,
			"surface": 1
		},
		"longestRun": 1877,
		"litRuns": 20,
		"site": "https://www.elkskier.com/",
		"statusFeed": "none",
		"season": {
			"open": "12-26",
			"close": "03-15",
			"set": true
		},
		"price": {
			"currency": "USD",
			"adult": 98,
			"season": "2026-27",
			"sources": ["https://www.elkskier.com/lift-ticket/"],
			"checked": "2026-12-28",
			"weekday": 82
		},
		"passes": [],
		"part": 18,
		"cams": "https://www.elkskier.com/webcams/"
	},
	{
		"id": "blue",
		"name": "Blue Mountain",
		"prov": "PA",
		"town": null,
		"region": "appalachia",
		"lat": 40.81562,
		"lon": -75.51317,
		"baseLat": 40.82099,
		"baseLon": -75.51336,
		"top": 468,
		"base": 140,
		"runs": 35,
		"levels": {
			"easy": 14,
			"intermediate": 6,
			"advanced": 11,
			"expert": 4
		},
		"mix": {
			"easy": .41,
			"intermediate": .25,
			"advanced": .21,
			"expert": .13
		},
		"lifts": {
			"chair": 5,
			"surface": 1,
			"carpet": 9
		},
		"longestRun": 1647,
		"litRuns": 55,
		"site": "https://www.skibluemt.com/",
		"statusFeed": "none",
		"season": {
			"open": "12-12",
			"close": "03-15"
		},
		"price": {
			"currency": "USD",
			"season": "unknown",
			"sources": [],
			"checked": "2026-12-28"
		},
		"passes": ["Ikon"],
		"part": 19,
		"cams": "https://www.skibluemt.com/mountain-cams/"
	},
	{
		"id": "spring",
		"name": "Spring Mountain",
		"prov": "PA",
		"town": "Spring Mount",
		"region": "appalachia",
		"lat": 40.27041,
		"lon": -75.45352,
		"baseLat": 40.27216,
		"baseLon": -75.45112,
		"top": 153,
		"base": 50,
		"runs": 7,
		"levels": {
			"easy": 1,
			"intermediate": 4,
			"advanced": 1,
			"expert": 1
		},
		"mix": {
			"easy": .06,
			"intermediate": .53,
			"advanced": .16,
			"expert": .25
		},
		"lifts": {
			"chair": 4,
			"surface": 1
		},
		"longestRun": 820,
		"litRuns": 0,
		"site": "https://springmountainadventures.com/",
		"statusFeed": "none",
		"season": {
			"open": "12-12",
			"close": "03-15",
			"shut": "2026-12-28"
		},
		"price": {
			"currency": "USD",
			"adult": 61,
			"season": "2026-27",
			"sources": ["https://springmountainadventures.com/rates-hours/daily-rates/"],
			"checked": "2026-12-28",
			"weekday": 48
		},
		"passes": ["Indy"],
		"part": 19,
		"cams": "https://springmountainadventures.com/webcam/"
	},
	{
		"id": "camelback",
		"name": "Camelback",
		"prov": "PA",
		"town": "Jackson",
		"region": "appalachia",
		"lat": 41.04832,
		"lon": -75.3527,
		"baseLat": 41.05113,
		"baseLon": -75.34825,
		"top": 622,
		"base": 377,
		"runs": 35,
		"levels": {
			"easy": 13,
			"intermediate": 13,
			"advanced": 6,
			"expert": 3
		},
		"mix": {
			"easy": .39,
			"intermediate": .39,
			"advanced": .13,
			"expert": .1
		},
		"lifts": {
			"chair": 9,
			"carpet": 5
		},
		"longestRun": 1416,
		"litRuns": 52,
		"site": "https://www.skicamelback.com/",
		"statusFeed": "none",
		"season": {
			"open": "12-12",
			"close": "03-15"
		},
		"price": {
			"currency": "USD",
			"season": "unknown",
			"sources": [],
			"checked": "2026-12-28"
		},
		"passes": ["Ikon"],
		"part": 19
	},
	{
		"id": "shawnee",
		"name": "Shawnee Mountain",
		"prov": "PA",
		"town": "Smithfield",
		"region": "appalachia",
		"lat": 41.03492,
		"lon": -75.07823,
		"baseLat": 41.03952,
		"baseLon": -75.08095,
		"top": 349,
		"base": 145,
		"runs": 25,
		"levels": {
			"easy": 11,
			"intermediate": 8,
			"advanced": 6
		},
		"mix": {
			"easy": .37,
			"intermediate": .42,
			"advanced": .21
		},
		"lifts": {
			"chair": 6,
			"carpet": 3
		},
		"longestRun": 1095,
		"litRuns": 0,
		"site": "https://shawneemt.com/",
		"statusFeed": "none",
		"season": {
			"open": "12-31",
			"close": "03-15",
			"set": true
		},
		"price": {
			"currency": "USD",
			"season": "unknown",
			"sources": [],
			"checked": "2026-12-28"
		},
		"passes": ["Indy"],
		"part": 19
	},
	{
		"id": "bigbear",
		"name": "Big Bear",
		"prov": "PA",
		"town": "Masthope",
		"region": "appalachia",
		"lat": 41.52606,
		"lon": -75.01916,
		"baseLat": 41.52793,
		"baseLon": -75.01405,
		"top": 391,
		"base": 213,
		"runs": 16,
		"levels": {
			"easy": 5,
			"intermediate": 6,
			"advanced": 4,
			"expert": 1
		},
		"mix": {
			"easy": .32,
			"intermediate": .29,
			"advanced": .32,
			"expert": .08
		},
		"lifts": {
			"chair": 4,
			"carpet": 2
		},
		"longestRun": 687,
		"litRuns": 0,
		"site": "https://www.ski-bigbear.com/",
		"statusFeed": "none",
		"season": {
			"open": "12-12",
			"close": "03-15",
			"shut": "2026-12-28"
		},
		"price": {
			"currency": "USD",
			"season": "unknown",
			"sources": [],
			"checked": "2026-12-28"
		},
		"passes": ["Indy"],
		"part": 19
	},
	{
		"id": "plattekill",
		"name": "Plattekill Mountain",
		"prov": "NY",
		"town": null,
		"region": "east",
		"lat": 42.28792,
		"lon": -74.6563,
		"baseLat": 42.28968,
		"baseLon": -74.65396,
		"top": 1008,
		"base": 713,
		"runs": 34,
		"levels": {
			"easy": 3,
			"intermediate": 17,
			"advanced": 7,
			"expert": 6,
			"unrated": 1
		},
		"mix": {
			"easy": .26,
			"intermediate": .42,
			"advanced": .14,
			"expert": .16,
			"unrated": .02
		},
		"lifts": { "chair": 2 },
		"longestRun": 2036,
		"litRuns": 0,
		"site": "https://plattekill.com",
		"statusFeed": "none",
		"season": {
			"open": "12-01",
			"close": "04-01"
		},
		"price": {
			"currency": "USD",
			"adult": 124,
			"season": "2026-27",
			"sources": ["https://plattekill.com/tickets/"],
			"checked": "2026-12-28",
			"weekday": 104
		},
		"passes": [],
		"part": 19,
		"cams": "https://plattekill.com/on-the-trail/#webCams"
	},
	{
		"id": "holiday",
		"name": "Holiday Mountain",
		"prov": "NY",
		"town": null,
		"region": "east",
		"lat": 41.62653,
		"lon": -74.60875,
		"baseLat": 41.62647,
		"baseLon": -74.61221,
		"top": 437,
		"base": 325,
		"runs": 20,
		"levels": {
			"easy": 7,
			"intermediate": 6,
			"advanced": 6,
			"expert": 1
		},
		"mix": {
			"easy": .4,
			"intermediate": .21,
			"advanced": .33,
			"expert": .06
		},
		"lifts": {
			"chair": 3,
			"surface": 1,
			"carpet": 1
		},
		"longestRun": 849,
		"litRuns": 5,
		"site": "https://skiholidaymtn.com/",
		"statusFeed": "none",
		"season": {
			"open": "12-01",
			"close": "04-01",
			"shut": "2026-12-28"
		},
		"price": {
			"currency": "USD",
			"adult": 85,
			"season": "unknown",
			"sources": ["https://skiholidaymtn.com/ski-snowboard-lift-tickets/"],
			"checked": "2026-12-28"
		},
		"passes": [],
		"part": 19,
		"cams": "https://skiholidaymtn.com/live-cams"
	},
	{
		"id": "creek",
		"name": "Mountain Creek",
		"prov": "NJ",
		"town": "Vernon",
		"region": "appalachia",
		"lat": 41.17842,
		"lon": -74.51666,
		"baseLat": 41.19126,
		"baseLon": -74.50706,
		"top": 446,
		"base": 140,
		"runs": 33,
		"levels": {
			"easy": 14,
			"intermediate": 10,
			"advanced": 9
		},
		"mix": {
			"easy": .33,
			"intermediate": .45,
			"advanced": .22
		},
		"lifts": {
			"chair": 6,
			"gondola": 1,
			"surface": 1,
			"carpet": 3
		},
		"longestRun": 1857,
		"litRuns": 5,
		"site": "https://mountaincreek.com/",
		"statusFeed": "none",
		"season": {
			"open": "12-12",
			"close": "03-15",
			"shut": "2026-12-28"
		},
		"price": {
			"currency": "USD",
			"season": "unknown",
			"sources": [],
			"checked": "2026-12-28"
		},
		"passes": [],
		"part": 19
	},
	{
		"id": "belleayre",
		"name": "Belleayre Mountain",
		"prov": "NY",
		"town": "Middletown",
		"region": "east",
		"lat": 42.13086,
		"lon": -74.51154,
		"baseLat": 42.14165,
		"baseLon": -74.50066,
		"top": 1044,
		"base": 628,
		"runs": 63,
		"levels": {
			"easy": 11,
			"intermediate": 31,
			"advanced": 12,
			"expert": 8,
			"unrated": 1
		},
		"mix": {
			"easy": .18,
			"intermediate": .59,
			"advanced": .1,
			"expert": .06,
			"unrated": .07
		},
		"lifts": {
			"chair": 4,
			"gondola": 1,
			"carpet": 3
		},
		"longestRun": 2049,
		"litRuns": 0,
		"site": "https://www.belleayre.com/",
		"statusFeed": "none",
		"season": {
			"open": "12-01",
			"close": "04-01"
		},
		"price": {
			"currency": "USD",
			"season": "unknown",
			"sources": [],
			"checked": "2026-12-28"
		},
		"passes": [],
		"part": 19
	},
	{
		"id": "windham",
		"name": "Windham",
		"prov": "NY",
		"town": "Windham",
		"region": "east",
		"lat": 42.29301,
		"lon": -74.2566,
		"baseLat": 42.30029,
		"baseLon": -74.25722,
		"top": 927,
		"base": 520,
		"runs": 54,
		"levels": {
			"easy": 12,
			"intermediate": 25,
			"advanced": 9,
			"expert": 8
		},
		"mix": {
			"easy": .3,
			"intermediate": .48,
			"advanced": .15,
			"expert": .07
		},
		"lifts": {
			"chair": 6,
			"carpet": 4
		},
		"longestRun": 2220,
		"litRuns": 0,
		"site": "https://www.windhammountainclub.com/",
		"statusFeed": "none",
		"season": {
			"open": "12-01",
			"close": "04-01"
		},
		"price": {
			"currency": "USD",
			"season": "unknown",
			"sources": [],
			"checked": "2026-12-28"
		},
		"passes": [],
		"part": 19,
		"cams": "https://www.windhammountainclub.com/mountain-cam/"
	},
	{
		"id": "hunter",
		"name": "Hunter Mountain",
		"prov": "NY",
		"town": "Hunter",
		"region": "east",
		"lat": 42.20313,
		"lon": -74.225,
		"baseLat": 42.20495,
		"baseLon": -74.20831,
		"top": 968,
		"base": 502,
		"runs": 56,
		"levels": {
			"easy": 11,
			"intermediate": 19,
			"advanced": 19,
			"expert": 7
		},
		"mix": {
			"easy": .16,
			"intermediate": .39,
			"advanced": .28,
			"expert": .16,
			"unrated": .01
		},
		"lifts": {
			"chair": 8,
			"surface": 1,
			"carpet": 1
		},
		"longestRun": 2230,
		"litRuns": 0,
		"site": "https://www.huntermtn.com",
		"statusFeed": "none",
		"season": {
			"open": "12-01",
			"close": "04-01"
		},
		"price": {
			"currency": "USD",
			"season": "unknown",
			"sources": [],
			"checked": "2026-12-28"
		},
		"passes": ["Epic"],
		"part": 19
	},
	{
		"id": "victorconstant",
		"name": "Victor Constant",
		"prov": "NY",
		"town": "West Point",
		"region": "east",
		"lat": 41.39295,
		"lon": -73.98195,
		"baseLat": 41.39579,
		"baseLon": -73.98368,
		"top": 296,
		"base": 143,
		"runs": 7,
		"levels": {
			"easy": 1,
			"intermediate": 4,
			"advanced": 2
		},
		"mix": {
			"easy": .06,
			"intermediate": .69,
			"advanced": .25
		},
		"lifts": {
			"chair": 1,
			"surface": 1
		},
		"longestRun": 710,
		"litRuns": 0,
		"site": "https://westpoint.armymwr.com/programs/victor-constant-ski-area",
		"statusFeed": "none",
		"season": {
			"open": "12-01",
			"close": "04-01"
		},
		"price": {
			"currency": "USD",
			"season": "unknown",
			"sources": [],
			"checked": "2026-12-28"
		},
		"passes": [],
		"part": 19
	},
	{
		"id": "otsego",
		"name": "Otsego",
		"prov": "MI",
		"town": "Gaylord",
		"region": "midwest",
		"lat": 45.03731,
		"lon": -84.65232,
		"baseLat": 45.03648,
		"baseLon": -84.6494,
		"top": 425,
		"base": 329,
		"runs": 19,
		"levels": {
			"easy": 7,
			"intermediate": 6,
			"advanced": 6
		},
		"mix": {
			"easy": .37,
			"intermediate": .36,
			"advanced": .25,
			"unrated": .02
		},
		"lifts": { "chair": 5 },
		"longestRun": 714,
		"litRuns": 2,
		"site": "https://otsegoclub.com/",
		"statusFeed": "none",
		"season": {
			"open": "12-26",
			"close": "03-20"
		},
		"price": {
			"currency": "USD",
			"season": "unknown",
			"sources": [],
			"checked": "2026-12-28"
		},
		"passes": [],
		"part": 20
	},
	{
		"id": "terrainpark",
		"name": "Searchmont",
		"prov": "ON",
		"town": null,
		"region": "east",
		"lat": 46.76749,
		"lon": -84.04422,
		"baseLat": 46.76823,
		"baseLon": -84.04646,
		"top": 424,
		"base": 235,
		"runs": 18,
		"levels": {
			"easy": 6,
			"intermediate": 5,
			"advanced": 7
		},
		"mix": {
			"easy": .32,
			"intermediate": .25,
			"advanced": .41,
			"unrated": .02
		},
		"lifts": {
			"chair": 4,
			"carpet": 1
		},
		"longestRun": 804,
		"litRuns": 0,
		"site": "https://searchmont.com/",
		"statusFeed": "none",
		"season": {
			"open": "12-05",
			"close": "03-25",
			"set": true
		},
		"price": {
			"currency": "CAD",
			"adult": 85,
			"season": "2026-27",
			"sources": ["https://searchmont.com/lift-tickets/"],
			"checked": "2026-12-28",
			"weekday": 80,
			"child": 80
		},
		"passes": [],
		"lidar": 1,
		"part": 20
	},
	{
		"id": "dufour",
		"name": "Mount Dufour",
		"prov": "ON",
		"town": "Elliot Lake",
		"region": "east",
		"lat": 46.38724,
		"lon": -82.63472,
		"baseLat": 46.38552,
		"baseLon": -82.63411,
		"top": 417,
		"base": 316,
		"runs": 7,
		"levels": {
			"easy": 2,
			"intermediate": 2,
			"advanced": 3
		},
		"mix": {
			"easy": .35,
			"intermediate": .3,
			"advanced": .35
		},
		"lifts": {
			"chair": 1,
			"surface": 1
		},
		"longestRun": 608,
		"litRuns": 0,
		"site": "https://www.mountdufour.com",
		"statusFeed": "none",
		"season": {
			"open": "12-10",
			"close": "03-25"
		},
		"price": {
			"currency": "CAD",
			"adult": 65,
			"season": "2025-26",
			"sources": ["http://www.mountdufour.com/index.php/ski-conditions/ticket-prices"],
			"checked": "2026-12-28",
			"child": 45
		},
		"passes": [],
		"lidar": 1,
		"part": 20
	},
	{
		"id": "kamiskotia",
		"name": "Mount Jamieson",
		"prov": "ON",
		"town": "Timmins",
		"region": "east",
		"lat": 48.53715,
		"lon": -81.54179,
		"baseLat": 48.53709,
		"baseLon": -81.53564,
		"top": 415,
		"base": 314,
		"runs": 24,
		"levels": {
			"easy": 4,
			"intermediate": 6,
			"advanced": 11,
			"expert": 3
		},
		"mix": {
			"easy": .25,
			"intermediate": .2,
			"advanced": .46,
			"expert": .08
		},
		"lifts": {
			"chair": 2,
			"surface": 1
		},
		"longestRun": 916,
		"litRuns": 0,
		"site": "https://www.mountjamieson.ca/",
		"statusFeed": "none",
		"season": {
			"open": "12-10",
			"close": "03-25",
			"shut": "2026-12-28"
		},
		"price": {
			"currency": "CAD",
			"season": "unknown",
			"sources": [],
			"checked": "2026-12-28"
		},
		"passes": [],
		"lidar": 1,
		"part": 20
	},
	{
		"id": "bluemountain",
		"name": "Blue Mountain",
		"prov": "ON",
		"town": "Collingwood",
		"region": "east",
		"lat": 44.4996,
		"lon": -80.31776,
		"baseLat": 44.50219,
		"baseLon": -80.31318,
		"top": 451,
		"base": 231,
		"runs": 51,
		"levels": {
			"easy": 14,
			"intermediate": 19,
			"advanced": 8,
			"expert": 10
		},
		"mix": {
			"easy": .2,
			"intermediate": .47,
			"advanced": .17,
			"expert": .16,
			"unrated": .01
		},
		"lifts": {
			"chair": 7,
			"surface": 1,
			"carpet": 5
		},
		"longestRun": 1573,
		"litRuns": 45,
		"site": "https://www.bluemountain.ca",
		"statusFeed": "none",
		"season": {
			"open": "12-10",
			"close": "03-25",
			"shut": "2026-12-28"
		},
		"price": {
			"currency": "CAD",
			"season": "unknown",
			"sources": [],
			"checked": "2026-12-28"
		},
		"passes": ["Ikon"],
		"lidar": 1,
		"part": 20,
		"cams": "https://www.bluemountain.ca/mountain/webcams"
	},
	{
		"id": "horseshoevalley",
		"name": "Horseshoe Valley",
		"prov": "ON",
		"town": "Oro-Medonte",
		"region": "east",
		"lat": 44.54649,
		"lon": -79.67359,
		"baseLat": 44.54889,
		"baseLon": -79.67405,
		"top": 402,
		"base": 312,
		"runs": 26,
		"levels": {
			"easy": 6,
			"intermediate": 14,
			"advanced": 6
		},
		"mix": {
			"easy": .24,
			"intermediate": .53,
			"advanced": .21,
			"unrated": .02
		},
		"lifts": {
			"chair": 4,
			"carpet": 3
		},
		"longestRun": 468,
		"litRuns": 16,
		"site": "https://www.horseshoeresort.com/",
		"statusFeed": "none",
		"season": {
			"open": "12-27",
			"close": "03-25",
			"set": true
		},
		"price": {
			"currency": "CAD",
			"adult": 109,
			"season": "2026-27",
			"sources": ["https://horseshoeresort.com/ski/lift-ticket-and-rentals-pricing/"],
			"checked": "2026-12-28",
			"weekday": 73
		},
		"passes": [],
		"lidar": 1,
		"part": 20,
		"cams": "https://horseshoeresort.com/webcams/"
	},
	{
		"id": "stlouismoonstone",
		"name": "Mount St. Louis Moonstone",
		"prov": "ON",
		"town": "Oro-Medonte",
		"region": "east",
		"lat": 44.6273,
		"lon": -79.66858,
		"baseLat": 44.62352,
		"baseLon": -79.66785,
		"top": 371,
		"base": 216,
		"runs": 41,
		"levels": {
			"easy": 13,
			"intermediate": 14,
			"advanced": 10,
			"expert": 4
		},
		"mix": {
			"easy": .32,
			"intermediate": .35,
			"advanced": .25,
			"expert": .08
		},
		"lifts": {
			"chair": 7,
			"carpet": 3
		},
		"longestRun": 923,
		"litRuns": 1,
		"site": "https://mountstlouis.com/",
		"statusFeed": "none",
		"season": {
			"open": "12-26",
			"close": "03-25",
			"set": true
		},
		"price": {
			"currency": "CAD",
			"season": "unknown",
			"sources": [],
			"checked": "2026-12-28"
		},
		"passes": [],
		"lidar": 1,
		"part": 20,
		"cams": "https://www.mountstlouis.com/webcams/"
	},
	{
		"id": "laurentianhill",
		"name": "Laurentian",
		"prov": "ON",
		"town": "North Bay",
		"region": "east",
		"lat": 46.33525,
		"lon": -79.43196,
		"baseLat": 46.33278,
		"baseLon": -79.43299,
		"top": 325,
		"base": 229,
		"runs": 8,
		"levels": {
			"easy": 1,
			"intermediate": 3,
			"advanced": 2,
			"expert": 2
		},
		"mix": {
			"easy": .13,
			"intermediate": .6,
			"advanced": .16,
			"expert": .11
		},
		"lifts": {
			"chair": 1,
			"surface": 1,
			"carpet": 1
		},
		"longestRun": 554,
		"litRuns": 0,
		"site": "https://www.laurentianskihill.com/",
		"statusFeed": "none",
		"season": {
			"open": "12-10",
			"close": "03-25"
		},
		"price": {
			"currency": "CAD",
			"season": "unknown",
			"sources": [],
			"checked": "2026-12-28"
		},
		"passes": [],
		"lidar": 1,
		"part": 20
	},
	{
		"id": "montkanasuta",
		"name": "Mont Kanasuta",
		"prov": "QC",
		"town": "Rouyn-Noranda",
		"region": "east",
		"lat": 48.17888,
		"lon": -79.40289,
		"baseLat": 48.17594,
		"baseLon": -79.40327,
		"top": 471,
		"base": 327,
		"runs": 14,
		"levels": {
			"easy": 3,
			"intermediate": 6,
			"advanced": 3,
			"expert": 2
		},
		"mix": {
			"easy": .18,
			"intermediate": .44,
			"advanced": .23,
			"expert": .15
		},
		"lifts": {
			"chair": 1,
			"surface": 1
		},
		"longestRun": 782,
		"litRuns": 4,
		"site": "https://www.kanasuta.com/",
		"statusFeed": "none",
		"season": {
			"open": "11-25",
			"close": "04-12"
		},
		"price": {
			"currency": "CAD",
			"season": "unknown",
			"sources": [],
			"checked": "2026-12-28"
		},
		"passes": ["Indy"],
		"lidar": 1,
		"part": 20
	},
	{
		"id": "hiddenvalleyhighlands",
		"name": "Hidden Valley Highlands",
		"prov": "ON",
		"town": "Huntsville",
		"region": "east",
		"lat": 45.35465,
		"lon": -79.1325,
		"baseLat": 45.3536,
		"baseLon": -79.12932,
		"top": 385,
		"base": 287,
		"runs": 14,
		"levels": {
			"easy": 4,
			"intermediate": 5,
			"advanced": 3,
			"expert": 2
		},
		"mix": {
			"easy": .43,
			"intermediate": .38,
			"advanced": .16,
			"expert": .03
		},
		"lifts": {
			"chair": 3,
			"surface": 1
		},
		"longestRun": 915,
		"litRuns": 0,
		"site": "https://skihiddenvalley.ca/",
		"statusFeed": "none",
		"season": {
			"open": "12-26",
			"close": "03-28",
			"set": true
		},
		"price": {
			"currency": "CAD",
			"adult": 75,
			"season": "2026-27",
			"sources": ["https://skihiddenvalley.ca/lift-tickets/"],
			"checked": "2026-12-28"
		},
		"passes": [],
		"lidar": 1,
		"part": 20,
		"cams": "https://skihiddenvalley.ca/trail-map-conditions/cams/"
	},
	{
		"id": "antoine",
		"name": "Antoine Mountain",
		"prov": "ON",
		"town": "Mattawan",
		"region": "east",
		"lat": 46.36412,
		"lon": -78.73916,
		"baseLat": 46.3675,
		"baseLon": -78.7362,
		"top": 362,
		"base": 175,
		"runs": 14,
		"levels": {
			"easy": 5,
			"intermediate": 5,
			"advanced": 1,
			"expert": 2,
			"unrated": 1
		},
		"mix": {
			"easy": .36,
			"intermediate": .45,
			"advanced": .06,
			"expert": .05,
			"unrated": .09
		},
		"lifts": {
			"chair": 1,
			"surface": 1
		},
		"longestRun": 778,
		"litRuns": 0,
		"site": "https://antoinemountain.ca/",
		"statusFeed": "none",
		"season": {
			"open": "12-10",
			"close": "03-25"
		},
		"price": {
			"currency": "CAD",
			"adult": 86,
			"season": "unknown",
			"sources": ["https://antoinemountain.ca/pages/tickets"],
			"checked": "2026-12-28"
		},
		"passes": [],
		"lidar": 1,
		"part": 20
	},
	{
		"id": "buffalo",
		"name": "Buffalo Ski Club",
		"prov": "NY",
		"town": "Boston",
		"region": "east",
		"lat": 42.67682,
		"lon": -78.69594,
		"baseLat": 42.68182,
		"baseLon": -78.69142,
		"top": 452,
		"base": 308,
		"runs": 35,
		"levels": {
			"easy": 10,
			"intermediate": 13,
			"advanced": 11,
			"expert": 1
		},
		"mix": {
			"easy": .31,
			"intermediate": .38,
			"advanced": .29,
			"expert": .02
		},
		"lifts": {
			"chair": 2,
			"surface": 3,
			"carpet": 1
		},
		"longestRun": 871,
		"litRuns": 0,
		"site": "https://www.buffaloskicenter.com/",
		"statusFeed": "none",
		"season": {
			"open": "12-01",
			"close": "04-01",
			"shut": "2026-12-28"
		},
		"price": {
			"currency": "USD",
			"season": "unknown",
			"sources": [],
			"checked": "2026-12-28"
		},
		"passes": ["Indy"],
		"part": 21,
		"cams": "https://www.buffaloskicenter.com/slope-cameras/"
	},
	{
		"id": "montvideo",
		"name": "Mont Vidéo",
		"prov": "QC",
		"town": "Barraute",
		"region": "east",
		"lat": 48.41758,
		"lon": -77.78188,
		"baseLat": 48.41842,
		"baseLon": -77.77704,
		"top": 469,
		"base": 372,
		"runs": 21,
		"levels": {
			"easy": 3,
			"intermediate": 8,
			"advanced": 4,
			"expert": 6
		},
		"mix": {
			"easy": .22,
			"intermediate": .45,
			"advanced": .18,
			"expert": .15
		},
		"lifts": {
			"chair": 1,
			"surface": 2
		},
		"longestRun": 834,
		"litRuns": 5,
		"site": "https://montvideo.ca/",
		"statusFeed": "none",
		"season": {
			"open": "12-19",
			"close": "04-12",
			"set": true
		},
		"price": {
			"currency": "CAD",
			"season": "unknown",
			"sources": [],
			"checked": "2026-12-28"
		},
		"passes": [],
		"lidar": 1,
		"part": 21
	},
	{
		"id": "hunthollow",
		"name": "Hunt Hollow",
		"prov": "NY",
		"town": "Naples",
		"region": "east",
		"lat": 42.64263,
		"lon": -77.48385,
		"baseLat": 42.64629,
		"baseLon": -77.47883,
		"top": 592,
		"base": 345,
		"runs": 22,
		"levels": {
			"easy": 6,
			"intermediate": 5,
			"advanced": 9,
			"expert": 2
		},
		"mix": {
			"easy": .33,
			"intermediate": .17,
			"advanced": .38,
			"expert": .11
		},
		"lifts": {
			"chair": 2,
			"surface": 1
		},
		"longestRun": 870,
		"litRuns": 7,
		"site": "https://www.hunthollow.com/",
		"statusFeed": "none",
		"season": {
			"open": "01-02",
			"close": "04-01",
			"set": true,
			"days": [
				3,
				4,
				5
			]
		},
		"price": {
			"currency": "USD",
			"season": "unknown",
			"sources": [],
			"checked": "2026-12-28"
		},
		"passes": ["Indy"],
		"part": 21
	},
	{
		"id": "bristol",
		"name": "Bristol Mountain",
		"prov": "NY",
		"town": null,
		"region": "east",
		"lat": 42.74181,
		"lon": -77.41324,
		"baseLat": 42.74542,
		"baseLon": -77.40523,
		"top": 654,
		"base": 307,
		"runs": 39,
		"levels": {
			"easy": 12,
			"intermediate": 22,
			"advanced": 4,
			"expert": 1
		},
		"mix": {
			"easy": .35,
			"intermediate": .5,
			"advanced": .12,
			"expert": .03
		},
		"lifts": {
			"chair": 5,
			"carpet": 1
		},
		"longestRun": 1400,
		"litRuns": 36,
		"site": "https://www.bristolmountain.com/",
		"statusFeed": "none",
		"season": {
			"open": "12-01",
			"close": "04-01"
		},
		"price": {
			"currency": "USD",
			"adult": 105,
			"season": "unknown",
			"sources": ["https://www.bristolmountain.com/lift-tickets/"],
			"checked": "2026-12-28",
			"weekday": 86
		},
		"passes": [],
		"part": 21,
		"cams": "https://www.bristolmountain.com/webcam/"
	},
	{
		"id": "calabogie",
		"name": "Calabogie Peaks",
		"prov": "ON",
		"town": "Calabogie",
		"region": "east",
		"lat": 45.26946,
		"lon": -76.7866,
		"baseLat": 45.27394,
		"baseLon": -76.78424,
		"top": 371,
		"base": 158,
		"runs": 20,
		"levels": {
			"easy": 6,
			"intermediate": 9,
			"advanced": 5
		},
		"mix": {
			"easy": .31,
			"intermediate": .43,
			"advanced": .26
		},
		"lifts": {
			"chair": 2,
			"carpet": 1
		},
		"longestRun": 1991,
		"litRuns": 0,
		"site": "https://www.calabogie.com/",
		"statusFeed": "none",
		"season": {
			"open": "12-10",
			"close": "03-25"
		},
		"price": {
			"currency": "CAD",
			"adult": 62,
			"season": "unknown",
			"sources": ["https://calabogie.com/product/all-day-lift-tickets/"],
			"checked": "2026-12-28"
		},
		"passes": ["Indy"],
		"lidar": 1,
		"part": 21,
		"cams": "https://calabogie.com/live-webcam/"
	},
	{
		"id": "pakenham",
		"name": "Mount Pakenham",
		"prov": "ON",
		"town": "Pakenham",
		"region": "east",
		"lat": 45.32114,
		"lon": -76.33459,
		"baseLat": 45.32326,
		"baseLon": -76.33174,
		"top": 214,
		"base": 135,
		"runs": 24,
		"levels": {
			"easy": 8,
			"intermediate": 4,
			"advanced": 3,
			"unrated": 9
		},
		"mix": {
			"easy": .48,
			"intermediate": .36,
			"advanced": .16
		},
		"lifts": {
			"chair": 3,
			"surface": 2,
			"carpet": 1
		},
		"longestRun": 596,
		"litRuns": 10,
		"site": "https://mountpakenham.com/",
		"statusFeed": "none",
		"season": {
			"open": "12-19",
			"close": "03-25",
			"set": true
		},
		"price": {
			"currency": "CAD",
			"season": "unknown",
			"sources": [],
			"checked": "2026-12-28"
		},
		"passes": [],
		"lidar": 1,
		"part": 21
	},
	{
		"id": "song",
		"name": "Song",
		"prov": "NY",
		"town": null,
		"region": "east",
		"lat": 42.77093,
		"lon": -76.16279,
		"baseLat": 42.77459,
		"baseLon": -76.16022,
		"top": 577,
		"base": 404,
		"runs": 23,
		"levels": {
			"easy": 8,
			"intermediate": 10,
			"advanced": 5
		},
		"mix": {
			"easy": .36,
			"intermediate": .35,
			"advanced": .29
		},
		"lifts": { "chair": 4 },
		"longestRun": 1310,
		"litRuns": 10,
		"site": "https://www.skicny.com/",
		"statusFeed": "none",
		"season": {
			"open": "12-01",
			"close": "04-01",
			"shut": "2026-12-28"
		},
		"price": {
			"currency": "USD",
			"adult": 92,
			"season": "2026-27",
			"sources": ["https://www.skicny.com/daily-lift-tickets/"],
			"checked": "2026-12-28",
			"child": 79
		},
		"passes": [],
		"part": 21
	},
	{
		"id": "labrador",
		"name": "Labrador Mountain",
		"prov": "NY",
		"town": null,
		"region": "east",
		"lat": 42.73904,
		"lon": -76.03679,
		"baseLat": 42.74341,
		"baseLon": -76.0304,
		"top": 566,
		"base": 362,
		"runs": 23,
		"levels": {
			"easy": 8,
			"intermediate": 7,
			"advanced": 8
		},
		"mix": {
			"easy": .34,
			"intermediate": .25,
			"advanced": .42
		},
		"lifts": {
			"chair": 3,
			"surface": 2
		},
		"longestRun": 1200,
		"litRuns": 0,
		"site": "https://www.skicny.com/",
		"statusFeed": "none",
		"season": {
			"open": "12-01",
			"close": "04-01",
			"shut": "2026-12-28"
		},
		"price": {
			"currency": "USD",
			"adult": 92,
			"season": "2026-27",
			"sources": ["https://www.skicny.com/daily-lift-tickets/"],
			"checked": "2026-12-28",
			"child": 79
		},
		"passes": [],
		"part": 21
	},
	{
		"id": "vorlage",
		"name": "Centre Vorlage",
		"prov": "QC",
		"town": "Wakefield",
		"region": "east",
		"lat": 45.64546,
		"lon": -75.93858,
		"baseLat": 45.64368,
		"baseLon": -75.93396,
		"top": 243,
		"base": 112,
		"runs": 18,
		"levels": {
			"easy": 3,
			"intermediate": 9,
			"advanced": 5,
			"expert": 1
		},
		"mix": {
			"easy": .19,
			"intermediate": .53,
			"advanced": .22,
			"expert": .04,
			"unrated": .02
		},
		"lifts": {
			"chair": 3,
			"carpet": 1
		},
		"longestRun": 724,
		"litRuns": 0,
		"site": "https://centrevorlage.ca/",
		"statusFeed": "none",
		"season": {
			"open": "12-10",
			"close": "03-25"
		},
		"price": {
			"currency": "CAD",
			"season": "unknown",
			"sources": [],
			"checked": "2026-12-28"
		},
		"passes": ["Indy"],
		"lidar": 1,
		"part": 21
	},
	{
		"id": "montstemarie",
		"name": "Mont Ste. Marie",
		"prov": "QC",
		"town": "Lac-Sainte-Marie",
		"region": "east",
		"lat": 45.93843,
		"lon": -75.86453,
		"baseLat": 45.94755,
		"baseLon": -75.8706,
		"top": 509,
		"base": 186,
		"runs": 26,
		"levels": {
			"easy": 1,
			"intermediate": 16,
			"advanced": 5,
			"expert": 3,
			"unrated": 1
		},
		"mix": {
			"easy": .02,
			"intermediate": .65,
			"advanced": .21,
			"expert": .11,
			"unrated": .01
		},
		"lifts": {
			"chair": 2,
			"surface": 1
		},
		"longestRun": 1903,
		"litRuns": 0,
		"site": "https://montstemarie.com/",
		"statusFeed": "none",
		"season": {
			"open": "11-25",
			"close": "04-12",
			"shut": "2026-12-28"
		},
		"price": {
			"currency": "CAD",
			"season": "unknown",
			"sources": [],
			"checked": "2026-12-28"
		},
		"passes": [],
		"lidar": 1,
		"part": 21,
		"cams": "https://montstemarie.com/pages/web-cam"
	},
	{
		"id": "edelweiss",
		"name": "Sommet Edelweiss",
		"prov": "QC",
		"town": "Wakefield",
		"region": "east",
		"lat": 45.64087,
		"lon": -75.85013,
		"baseLat": 45.64619,
		"baseLon": -75.85194,
		"top": 345,
		"base": 153,
		"runs": 21,
		"levels": {
			"easy": 10,
			"intermediate": 6,
			"advanced": 4,
			"park": 1
		},
		"mix": {
			"easy": .42,
			"intermediate": .32,
			"advanced": .22,
			"park": .04
		},
		"lifts": {
			"chair": 3,
			"carpet": 3
		},
		"longestRun": 1248,
		"litRuns": 17,
		"site": "https://www.sommets.com/en/ski-mountains/sommet-edelweiss/",
		"statusFeed": "none",
		"season": {
			"open": "12-19",
			"close": "03-25",
			"set": true
		},
		"price": {
			"currency": "CAD",
			"adult": 71.99,
			"season": "2026-27",
			"sources": ["https://www.sommets.com/en/what-to-do/skiing-snowboarding/rates/"],
			"checked": "2026-12-28",
			"child": 47.99
		},
		"passes": [],
		"lidar": 1,
		"part": 21,
		"cams": "https://www.sommets.com/en/webcams/"
	},
	{
		"id": "montcascades",
		"name": "Mont Cascades Ski",
		"prov": "QC",
		"town": "Cantley",
		"region": "east",
		"lat": 45.5889,
		"lon": -75.84506,
		"baseLat": 45.59251,
		"baseLon": -75.85039,
		"top": 293,
		"base": 146,
		"runs": 23,
		"levels": {
			"easy": 4,
			"intermediate": 14,
			"advanced": 5
		},
		"mix": {
			"easy": .08,
			"intermediate": .68,
			"advanced": .23,
			"unrated": .01
		},
		"lifts": {
			"chair": 4,
			"carpet": 2
		},
		"longestRun": 817,
		"litRuns": 3,
		"site": "https://montcascades.ca/",
		"statusFeed": "none",
		"season": {
			"open": "12-21",
			"close": "04-12",
			"set": true
		},
		"price": {
			"currency": "CAD",
			"adult": 61,
			"season": "2026-27",
			"sources": ["https://montcascades.ca/ski/tickets/"],
			"checked": "2026-12-28",
			"weekday": 50
		},
		"passes": [],
		"lidar": 1,
		"part": 21,
		"cams": "https://montcascades.ca/ski/"
	},
	{
		"id": "royal",
		"name": "Royal Mountain",
		"prov": "NY",
		"town": "Caroga",
		"region": "east",
		"lat": 43.08331,
		"lon": -74.50656,
		"baseLat": 43.08113,
		"baseLon": -74.50311,
		"top": 529,
		"base": 373,
		"runs": 14,
		"levels": {
			"easy": 5,
			"intermediate": 3,
			"advanced": 6
		},
		"mix": {
			"easy": .4,
			"intermediate": .28,
			"advanced": .32
		},
		"lifts": {
			"chair": 3,
			"carpet": 1
		},
		"longestRun": 713,
		"litRuns": 0,
		"site": "https://www.royalmountain.com/",
		"statusFeed": "none",
		"season": {
			"open": "12-01",
			"close": "04-01"
		},
		"price": {
			"currency": "USD",
			"adult": 60,
			"season": "2026-27",
			"sources": ["https://www.royalmountain.com/lifttickets"],
			"checked": "2026-12-28",
			"child": 45
		},
		"passes": [],
		"part": 22,
		"cams": "https://www.royalmountain.com/webcams"
	},
	{
		"id": "woodsvalley",
		"name": "Woods Valley",
		"prov": "NY",
		"town": "Western District",
		"region": "east",
		"lat": 43.29891,
		"lon": -75.37918,
		"baseLat": 43.30175,
		"baseLon": -75.3835,
		"top": 323,
		"base": 174,
		"runs": 19,
		"levels": {
			"easy": 5,
			"intermediate": 3,
			"advanced": 7,
			"expert": 4
		},
		"mix": {
			"easy": .34,
			"intermediate": .21,
			"advanced": .33,
			"expert": .13
		},
		"lifts": {
			"chair": 2,
			"surface": 1
		},
		"longestRun": 944,
		"litRuns": 0,
		"site": "https://woodsvalleyskiarea.com/",
		"statusFeed": "none",
		"season": {
			"open": "12-01",
			"close": "04-01",
			"shut": "2026-12-28"
		},
		"price": {
			"currency": "USD",
			"adult": 65,
			"season": "unknown",
			"sources": ["https://woodsvalleyskiarea.com/lift-tickets/"],
			"checked": "2026-12-28",
			"child": 55
		},
		"passes": [],
		"part": 22,
		"cams": "https://woodsvalleyskiarea.com/webcams/"
	},
	{
		"id": "oak",
		"name": "Oak Mountain",
		"prov": "NY",
		"town": "Speculator",
		"region": "east",
		"lat": 43.51925,
		"lon": -74.362,
		"baseLat": 43.5129,
		"baseLon": -74.36107,
		"top": 737,
		"base": 558,
		"runs": 21,
		"levels": {
			"easy": 11,
			"intermediate": 6,
			"advanced": 4
		},
		"mix": {
			"easy": .53,
			"intermediate": .32,
			"advanced": .15
		},
		"lifts": {
			"chair": 1,
			"surface": 2,
			"carpet": 1
		},
		"longestRun": 1783,
		"litRuns": 0,
		"site": "https://oakmountainski.com/oak/",
		"statusFeed": "none",
		"season": {
			"open": "12-01",
			"close": "04-01"
		},
		"price": {
			"currency": "USD",
			"adult": 62,
			"season": "2026-27",
			"sources": ["https://oakmountainski.com/the-mountain/tickets/rates"],
			"checked": "2026-12-28",
			"child": 45
		},
		"passes": [],
		"part": 22,
		"cams": "https://oakmountainski.com/the-mountain/webcam"
	},
	{
		"id": "ridge",
		"name": "Snow Ridge",
		"prov": "NY",
		"town": "Turin",
		"region": "east",
		"lat": 43.63993,
		"lon": -75.42472,
		"baseLat": 43.6407,
		"baseLon": -75.42146,
		"top": 537,
		"base": 398,
		"runs": 22,
		"levels": {
			"easy": 3,
			"intermediate": 10,
			"advanced": 9
		},
		"mix": {
			"easy": .12,
			"intermediate": .47,
			"advanced": .41
		},
		"lifts": {
			"chair": 4,
			"surface": 1,
			"carpet": 1
		},
		"longestRun": 799,
		"litRuns": 0,
		"site": "https://snowridge.com",
		"statusFeed": "none",
		"season": {
			"open": "01-02",
			"close": "04-01",
			"set": true
		},
		"price": {
			"currency": "USD",
			"adult": 65,
			"season": "unknown",
			"sources": ["https://snowridge.com/ticket-and-rental-rates/"],
			"checked": "2026-12-28",
			"weekday": 55
		},
		"passes": ["Indy"],
		"part": 22,
		"cams": "https://snowridge.com/live-feed/"
	},
	{
		"id": "gore",
		"name": "Gore Mountain",
		"prov": "NY",
		"town": "North Creek",
		"region": "east",
		"lat": 43.6821,
		"lon": -74.02004,
		"baseLat": 43.6954,
		"baseLon": -73.99215,
		"top": 1090,
		"base": 321,
		"runs": 113,
		"levels": {
			"easy": 11,
			"intermediate": 54,
			"advanced": 36,
			"expert": 11,
			"unrated": 1
		},
		"mix": {
			"easy": .12,
			"intermediate": .47,
			"advanced": .32,
			"expert": .08
		},
		"lifts": {
			"chair": 10,
			"gondola": 1,
			"surface": 1,
			"carpet": 2
		},
		"longestRun": 2030,
		"litRuns": 0,
		"site": "https://goremountain.com",
		"statusFeed": "none",
		"season": {
			"open": "12-01",
			"close": "04-01"
		},
		"price": {
			"currency": "USD",
			"season": "unknown",
			"sources": [],
			"checked": "2026-12-28"
		},
		"passes": [],
		"part": 22
	},
	{
		"id": "mccauley",
		"name": "McCauley Mountain",
		"prov": "NY",
		"town": "Old Forge",
		"region": "east",
		"lat": 43.69587,
		"lon": -74.96149,
		"baseLat": 43.69899,
		"baseLon": -74.96204,
		"top": 706,
		"base": 550,
		"runs": 19,
		"levels": {
			"easy": 5,
			"intermediate": 10,
			"advanced": 4
		},
		"mix": {
			"easy": .41,
			"intermediate": .38,
			"advanced": .21
		},
		"lifts": {
			"chair": 1,
			"surface": 4
		},
		"longestRun": 1003,
		"litRuns": 0,
		"site": "https://mccauleyny.com/",
		"statusFeed": "none",
		"season": {
			"open": "12-01",
			"close": "04-01",
			"shut": "2026-12-28"
		},
		"price": {
			"currency": "USD",
			"adult": 45,
			"season": "unknown",
			"sources": ["https://mccauleyny.com/rates.html"],
			"checked": "2026-12-28",
			"weekday": 35,
			"child": 35
		},
		"passes": [],
		"part": 22,
		"cams": "https://mccauleyny.com/webcams.html"
	},
	{
		"id": "whiteface",
		"name": "Whiteface",
		"prov": "NY",
		"town": "Wilmington",
		"region": "east",
		"lat": 44.3621,
		"lon": -73.88272,
		"baseLat": 44.35323,
		"baseLon": -73.86119,
		"top": 1334,
		"base": 372,
		"runs": 101,
		"levels": {
			"easy": 20,
			"intermediate": 38,
			"advanced": 31,
			"expert": 12
		},
		"mix": {
			"easy": .2,
			"intermediate": .36,
			"advanced": .31,
			"expert": .13
		},
		"lifts": {
			"chair": 8,
			"gondola": 1,
			"carpet": 2
		},
		"longestRun": 2949,
		"litRuns": 0,
		"site": "https://www.whiteface.com/",
		"statusFeed": "none",
		"season": {
			"open": "12-01",
			"close": "04-01"
		},
		"price": {
			"currency": "USD",
			"season": "unknown",
			"sources": [],
			"checked": "2026-12-28"
		},
		"passes": ["Mountain Collective"],
		"part": 22
	},
	{
		"id": "titus",
		"name": "Titus Mountain",
		"prov": "NY",
		"town": "Malone",
		"region": "east",
		"lat": 44.75407,
		"lon": -74.23994,
		"baseLat": 44.76318,
		"baseLon": -74.23475,
		"top": 609,
		"base": 320,
		"runs": 46,
		"levels": {
			"easy": 13,
			"intermediate": 21,
			"advanced": 9,
			"expert": 3
		},
		"mix": {
			"easy": .35,
			"intermediate": .44,
			"advanced": .21
		},
		"lifts": {
			"chair": 8,
			"carpet": 1
		},
		"longestRun": 1540,
		"litRuns": 15,
		"site": "https://www.titusmountain.com/",
		"statusFeed": "none",
		"season": {
			"open": "12-01",
			"close": "04-01"
		},
		"price": {
			"currency": "USD",
			"season": "unknown",
			"sources": [],
			"checked": "2026-12-28"
		},
		"passes": ["Indy"],
		"part": 22,
		"cams": "https://www.titusmountain.com/snowcams"
	},
	{
		"id": "montrigaud",
		"name": "Mont Rigaud",
		"prov": "QC",
		"town": "Rigaud",
		"region": "east",
		"lat": 45.46567,
		"lon": -74.33523,
		"baseLat": 45.46814,
		"baseLon": -74.33838,
		"top": 166,
		"base": 58,
		"runs": 7,
		"levels": {
			"easy": 2,
			"intermediate": 2,
			"advanced": 3
		},
		"mix": {
			"easy": .34,
			"intermediate": .24,
			"advanced": .4,
			"unrated": .02
		},
		"lifts": {
			"chair": 2,
			"carpet": 1
		},
		"longestRun": 1079,
		"litRuns": 0,
		"site": "https://montrigaud.com/",
		"statusFeed": "none",
		"season": {
			"open": "12-19",
			"close": "04-12"
		},
		"price": {
			"currency": "CAD",
			"adult": 57,
			"season": "2026-27",
			"sources": ["https://montrigaud.com/en/winter-tickets/"],
			"checked": "2026-12-28",
			"weekday": 49
		},
		"passes": ["Indy"],
		"lidar": 1,
		"part": 22,
		"cams": "https://montrigaud.com/webcams/"
	},
	{
		"id": "campfortune",
		"name": "Camp Fortune",
		"prov": "QC",
		"town": "Chelsea",
		"region": "east",
		"lat": 45.51101,
		"lon": -75.84471,
		"baseLat": 45.5084,
		"baseLon": -75.853,
		"top": 353,
		"base": 171,
		"runs": 25,
		"levels": {
			"easy": 6,
			"intermediate": 10,
			"advanced": 6,
			"expert": 3
		},
		"mix": {
			"easy": .18,
			"intermediate": .48,
			"advanced": .2,
			"expert": .14
		},
		"lifts": {
			"chair": 5,
			"carpet": 2
		},
		"longestRun": 1072,
		"litRuns": 21,
		"site": "https://campfortune.com/",
		"statusFeed": "runs",
		"season": {
			"open": "12-19",
			"close": "03-25",
			"set": true
		},
		"price": {
			"currency": "CAD",
			"adult": 67,
			"season": "2026-27",
			"sources": ["https://campfortune.com/en/lift-tickets/"],
			"checked": "2026-12-28"
		},
		"passes": ["Indy"],
		"lidar": 1,
		"part": 22,
		"cams": "https://campfortune.com/fr/webcam/"
	},
	{
		"id": "monthabitant",
		"name": "Mont Habitant",
		"prov": "QC",
		"town": "Saint-Sauveur",
		"region": "east",
		"lat": 45.87765,
		"lon": -74.17295,
		"baseLat": 45.88051,
		"baseLon": -74.17578,
		"top": 369,
		"base": 206,
		"runs": 13,
		"levels": {
			"easy": 3,
			"intermediate": 7,
			"advanced": 3
		},
		"mix": {
			"easy": .2,
			"intermediate": .58,
			"advanced": .22
		},
		"lifts": {
			"chair": 2,
			"carpet": 1
		},
		"longestRun": 1078,
		"litRuns": 13,
		"site": "https://www.monthabitant.com",
		"statusFeed": "none",
		"season": {
			"open": "12-10",
			"close": "04-12",
			"set": true
		},
		"price": {
			"currency": "CAD",
			"season": "unknown",
			"sources": [],
			"checked": "2026-12-28"
		},
		"passes": [],
		"lidar": 1,
		"part": 22
	},
	{
		"id": "saintsauveur",
		"name": "Sommet Saint-Sauveur",
		"prov": "QC",
		"town": "Saint-Sauveur",
		"region": "east",
		"lat": 45.88206,
		"lon": -74.13887,
		"baseLat": 45.88657,
		"baseLon": -74.14374,
		"top": 408,
		"base": 198,
		"runs": 42,
		"levels": {
			"easy": 9,
			"intermediate": 11,
			"advanced": 20,
			"expert": 2
		},
		"mix": {
			"easy": .22,
			"intermediate": .26,
			"advanced": .49,
			"expert": .03,
			"unrated": .01
		},
		"lifts": {
			"chair": 9,
			"surface": 2,
			"carpet": 6
		},
		"longestRun": 1312,
		"litRuns": 38,
		"site": "https://www.sommets.com/fr/montagne-de-ski/sommet-saint-sauveur/",
		"statusFeed": "summary",
		"season": {
			"open": "11-25",
			"close": "04-12"
		},
		"price": {
			"currency": "CAD",
			"adult": 103.99,
			"season": "2026-27",
			"sources": ["https://www.sommets.com/en/what-to-do/skiing-snowboarding/rates/"],
			"checked": "2026-12-28",
			"child": 64.99
		},
		"passes": [],
		"lidar": 1,
		"part": 22,
		"cams": "https://www.sommets.com/fr/webcams/"
	},
	{
		"id": "morinheights",
		"name": "Sommet Morin Heights",
		"prov": "QC",
		"town": "Morin-Heights",
		"region": "east",
		"lat": 45.89953,
		"lon": -74.27344,
		"baseLat": 45.90014,
		"baseLon": -74.27071,
		"top": 453,
		"base": 299,
		"runs": 30,
		"levels": {
			"easy": 8,
			"intermediate": 11,
			"advanced": 10,
			"expert": 1
		},
		"mix": {
			"easy": .35,
			"intermediate": .33,
			"advanced": .3,
			"expert": .01
		},
		"lifts": {
			"chair": 4,
			"carpet": 1
		},
		"longestRun": 874,
		"litRuns": 18,
		"site": "https://www.sommets.com/en/discover-les-sommets/sommet-morin-heights-winter/",
		"statusFeed": "none",
		"season": {
			"open": "11-25",
			"close": "04-12"
		},
		"price": {
			"currency": "CAD",
			"adult": 80.99,
			"season": "2026-27",
			"sources": ["https://www.sommets.com/en/what-to-do/skiing-snowboarding/rates/"],
			"checked": "2026-12-28",
			"child": 51.99
		},
		"passes": [],
		"lidar": 1,
		"part": 23,
		"cams": "https://www.sommets.com/en/webcams/"
	},
	{
		"id": "olympia",
		"name": "Sommet Olympia",
		"prov": "QC",
		"town": "Piedmont",
		"region": "east",
		"lat": 45.91489,
		"lon": -74.11714,
		"baseLat": 45.91392,
		"baseLon": -74.12408,
		"top": 440,
		"base": 245,
		"runs": 35,
		"levels": {
			"easy": 13,
			"intermediate": 10,
			"advanced": 6,
			"expert": 6
		},
		"mix": {
			"easy": .35,
			"intermediate": .32,
			"advanced": .18,
			"expert": .15
		},
		"lifts": {
			"chair": 3,
			"surface": 2,
			"carpet": 1
		},
		"longestRun": 984,
		"litRuns": 24,
		"site": "https://www.sommets.com/fr/discover-les-sommets/sommet-olympia/",
		"statusFeed": "none",
		"season": {
			"open": "11-25",
			"close": "04-12"
		},
		"price": {
			"currency": "CAD",
			"adult": 80.99,
			"season": "2026-27",
			"sources": ["https://www.sommets.com/en/what-to-do/skiing-snowboarding/rates/"],
			"checked": "2026-12-28",
			"child": 51.99
		},
		"passes": [],
		"lidar": 1,
		"part": 23
	},
	{
		"id": "montgabriel",
		"name": "Sommet Gabriel",
		"prov": "QC",
		"town": "Sainte-Adèle",
		"region": "east",
		"lat": 45.91926,
		"lon": -74.15496,
		"baseLat": 45.92282,
		"baseLon": -74.15132,
		"top": 342,
		"base": 183,
		"runs": 25,
		"levels": {
			"easy": 2,
			"intermediate": 11,
			"advanced": 5,
			"expert": 7
		},
		"mix": {
			"easy": .13,
			"intermediate": .45,
			"advanced": .2,
			"expert": .21
		},
		"lifts": {
			"chair": 3,
			"surface": 1,
			"carpet": 1
		},
		"longestRun": 902,
		"litRuns": 0,
		"site": "https://www.sommets.com/en/discover-les-sommets/sommet-gabriel/",
		"statusFeed": "none",
		"season": {
			"open": "12-12",
			"close": "04-12",
			"set": true
		},
		"price": {
			"currency": "CAD",
			"adult": 58.99,
			"season": "2026-27",
			"sources": ["https://www.sommets.com/en/what-to-do/skiing-snowboarding/rates/"],
			"checked": "2026-12-28",
			"child": 39.99
		},
		"passes": [],
		"lidar": 1,
		"part": 23,
		"cams": "https://www.sommets.com/en/webcams/"
	},
	{
		"id": "chantecler",
		"name": "Ski Chantecler",
		"prov": "QC",
		"town": "Sainte-Adèle",
		"region": "east",
		"lat": 45.95716,
		"lon": -74.1717,
		"baseLat": 45.96132,
		"baseLon": -74.17163,
		"top": 458,
		"base": 274,
		"runs": 25,
		"levels": {
			"easy": 7,
			"intermediate": 8,
			"advanced": 3,
			"expert": 7
		},
		"mix": {
			"easy": .31,
			"intermediate": .23,
			"advanced": .14,
			"expert": .32
		},
		"lifts": {
			"chair": 2,
			"carpet": 1
		},
		"longestRun": 1376,
		"litRuns": 0,
		"site": "https://www.skichantecler.com/",
		"statusFeed": "none",
		"season": {
			"open": "12-12",
			"close": "04-12",
			"set": true
		},
		"price": {
			"currency": "CAD",
			"season": "unknown",
			"sources": [],
			"checked": "2026-12-28"
		},
		"passes": [],
		"lidar": 1,
		"part": 23
	},
	{
		"id": "belleneige",
		"name": "Belle Neige",
		"prov": "QC",
		"town": "Val-Morin",
		"region": "east",
		"lat": 46.00202,
		"lon": -74.21949,
		"baseLat": 46.00284,
		"baseLon": -74.21559,
		"top": 458,
		"base": 330,
		"runs": 19,
		"levels": {
			"easy": 6,
			"intermediate": 4,
			"advanced": 6,
			"expert": 3
		},
		"mix": {
			"easy": .34,
			"intermediate": .23,
			"advanced": .32,
			"expert": .08,
			"unrated": .02
		},
		"lifts": {
			"chair": 2,
			"surface": 1,
			"carpet": 1
		},
		"longestRun": 953,
		"litRuns": 0,
		"site": "https://belleneige.com/",
		"statusFeed": "none",
		"season": {
			"open": "11-25",
			"close": "04-12"
		},
		"price": {
			"currency": "CAD",
			"season": "unknown",
			"sources": [],
			"checked": "2026-12-28"
		},
		"passes": [],
		"lidar": 1,
		"part": 23
	},
	{
		"id": "valleebleue",
		"name": "Vallée Bleue",
		"prov": "QC",
		"town": "Val-David",
		"region": "east",
		"lat": 46.02381,
		"lon": -74.21924,
		"baseLat": 46.0253,
		"baseLon": -74.21767,
		"top": 415,
		"base": 317,
		"runs": 24,
		"levels": {
			"easy": 6,
			"intermediate": 10,
			"advanced": 7,
			"expert": 1
		},
		"mix": {
			"easy": .32,
			"intermediate": .45,
			"advanced": .22,
			"expert": .01
		},
		"lifts": {
			"chair": 2,
			"carpet": 1
		},
		"longestRun": 802,
		"litRuns": 0,
		"site": "https://www.valleebleue.com/",
		"statusFeed": "none",
		"season": {
			"open": "11-25",
			"close": "04-12"
		},
		"price": {
			"currency": "CAD",
			"adult": 73,
			"season": "2026-27",
			"sources": ["https://www.valleebleue.com/tarifs/billets-journaliers/"],
			"checked": "2026-12-28",
			"weekday": 35,
			"child": 45
		},
		"passes": ["Indy"],
		"lidar": 1,
		"part": 23
	},
	{
		"id": "montcalm",
		"name": "Ski Montcalm",
		"prov": "QC",
		"town": "Rawdon",
		"region": "east",
		"lat": 46.03982,
		"lon": -73.82971,
		"baseLat": 46.04376,
		"baseLon": -73.8316,
		"top": 324,
		"base": 213,
		"runs": 23,
		"levels": {
			"easy": 8,
			"intermediate": 8,
			"advanced": 5,
			"unrated": 2
		},
		"mix": {
			"easy": .38,
			"intermediate": .38,
			"advanced": .18,
			"unrated": .06
		},
		"lifts": {
			"chair": 5,
			"surface": 3,
			"carpet": 1
		},
		"longestRun": 994,
		"litRuns": 0,
		"site": "https://www.skimontcalm.com/",
		"statusFeed": "none",
		"season": {
			"open": "11-25",
			"close": "04-12"
		},
		"price": {
			"currency": "CAD",
			"adult": 60,
			"season": "2026-27",
			"sources": ["https://skimontcalm.com/billets-et-abonnements/billet-ski/"],
			"checked": "2026-12-28",
			"child": 40
		},
		"passes": [],
		"lidar": 1,
		"part": 23
	},
	{
		"id": "montblanc",
		"name": "Ski Mont Blanc",
		"prov": "QC",
		"town": "Mont-Blanc",
		"region": "east",
		"lat": 46.1034,
		"lon": -74.48873,
		"baseLat": 46.10765,
		"baseLon": -74.48989,
		"top": 542,
		"base": 343,
		"runs": 42,
		"levels": {
			"easy": 7,
			"intermediate": 12,
			"advanced": 15,
			"expert": 8
		},
		"mix": {
			"easy": .25,
			"intermediate": .27,
			"advanced": .34,
			"expert": .14
		},
		"lifts": {
			"chair": 5,
			"carpet": 2
		},
		"longestRun": 1759,
		"litRuns": 12,
		"site": "https://www.skimontblanc.com",
		"statusFeed": "none",
		"season": {
			"open": "12-11",
			"close": "03-25",
			"set": true
		},
		"price": {
			"currency": "CAD",
			"season": "unknown",
			"sources": [],
			"checked": "2026-12-28"
		},
		"passes": ["Indy"],
		"lidar": 1,
		"part": 23,
		"cams": "https://skimontblanc.com/info-montagne/webcams/"
	},
	{
		"id": "tremblant",
		"name": "Mont Tremblant",
		"prov": "QC",
		"town": "Mont-Tremblant",
		"region": "east",
		"lat": 46.21647,
		"lon": -74.55611,
		"baseLat": 46.21394,
		"baseLon": -74.5846,
		"top": 874,
		"base": 257,
		"runs": 122,
		"levels": {
			"easy": 28,
			"intermediate": 41,
			"advanced": 38,
			"expert": 15
		},
		"mix": {
			"easy": .3,
			"intermediate": .27,
			"advanced": .32,
			"expert": .11
		},
		"lifts": {
			"chair": 9,
			"gondola": 2,
			"carpet": 4
		},
		"longestRun": 3343,
		"litRuns": 1,
		"site": "https://www.tremblant.ca",
		"statusFeed": "none",
		"season": {
			"open": "11-26",
			"close": "04-18"
		},
		"price": {
			"currency": "CAD",
			"season": "unknown",
			"sources": [],
			"checked": "2026-12-28"
		},
		"passes": ["Ikon"],
		"lidar": 1,
		"part": 23
	},
	{
		"id": "touristiquevalsaintcom",
		"name": "Val Saint-Côme",
		"prov": "QC",
		"town": "Saint-Côme",
		"region": "east",
		"lat": 46.27571,
		"lon": -73.87488,
		"baseLat": 46.27219,
		"baseLon": -73.87092,
		"top": 577,
		"base": 312,
		"runs": 28,
		"levels": {
			"easy": 3,
			"intermediate": 8,
			"advanced": 6,
			"expert": 3,
			"unrated": 8
		},
		"mix": {
			"easy": .14,
			"intermediate": .32,
			"advanced": .2,
			"expert": .06,
			"unrated": .28
		},
		"lifts": { "chair": 3 },
		"longestRun": 1485,
		"litRuns": 0,
		"site": "https://www.valsaintcome.com/",
		"statusFeed": "none",
		"season": {
			"open": "11-25",
			"close": "04-12"
		},
		"price": {
			"currency": "CAD",
			"season": "unknown",
			"sources": [],
			"checked": "2026-12-28"
		},
		"passes": [],
		"lidar": 1,
		"part": 23
	},
	{
		"id": "lareserve",
		"name": "Ski La Réserve",
		"prov": "QC",
		"town": "Saint-Donat",
		"region": "east",
		"lat": 46.28208,
		"lon": -74.18852,
		"baseLat": 46.28587,
		"baseLon": -74.18441,
		"top": 688,
		"base": 442,
		"runs": 31,
		"levels": {
			"easy": 6,
			"intermediate": 8,
			"advanced": 9,
			"expert": 8
		},
		"mix": {
			"easy": .26,
			"intermediate": .26,
			"advanced": .23,
			"expert": .24
		},
		"lifts": {
			"chair": 2,
			"carpet": 1
		},
		"longestRun": 1041,
		"litRuns": 0,
		"site": "https://skilareserve.com/",
		"statusFeed": "none",
		"season": {
			"open": "11-25",
			"close": "04-12"
		},
		"price": {
			"currency": "CAD",
			"adult": 60,
			"season": "2026-27",
			"sources": ["https://skilareserve.com/tarifications/"],
			"checked": "2026-12-28",
			"child": 35
		},
		"passes": [],
		"lidar": 1,
		"part": 23,
		"cams": "https://skilareserve.com/webcam"
	},
	{
		"id": "garceau",
		"name": "Ski Garceau",
		"prov": "QC",
		"town": "Saint-Donat",
		"region": "east",
		"lat": 46.33972,
		"lon": -74.21392,
		"baseLat": 46.33733,
		"baseLon": -74.21934,
		"top": 641,
		"base": 388,
		"runs": 31,
		"levels": {
			"easy": 14,
			"intermediate": 3,
			"advanced": 6,
			"expert": 7,
			"unrated": 1
		},
		"mix": {
			"easy": .42,
			"intermediate": .1,
			"advanced": .19,
			"expert": .22,
			"unrated": .07
		},
		"lifts": {
			"chair": 2,
			"carpet": 1
		},
		"longestRun": 1824,
		"litRuns": 0,
		"site": "https://skigarceau.com/",
		"statusFeed": "none",
		"season": {
			"open": "11-25",
			"close": "04-12"
		},
		"price": {
			"currency": "CAD",
			"adult": 69,
			"season": "2026-27",
			"sources": ["https://skigarceau.com/tarifs/"],
			"checked": "2026-12-28",
			"weekday": 56,
			"child": 36
		},
		"passes": [],
		"lidar": 1,
		"part": 23,
		"cams": "https://skigarceau.com/#nos-webcams"
	},
	{
		"id": "powderridge",
		"name": "Powder Ridge",
		"prov": "CT",
		"town": "Meriden",
		"region": "appalachia",
		"lat": 41.50083,
		"lon": -72.74149,
		"baseLat": 41.50286,
		"baseLon": -72.73728,
		"top": 244,
		"base": 116,
		"runs": 10,
		"levels": {
			"easy": 4,
			"intermediate": 4,
			"advanced": 2
		},
		"mix": {
			"easy": .33,
			"intermediate": .45,
			"advanced": .21
		},
		"lifts": {
			"chair": 4,
			"carpet": 3
		},
		"longestRun": 494,
		"litRuns": 0,
		"site": "https://powderridgepark.com/",
		"statusFeed": "none",
		"season": {
			"open": "12-12",
			"close": "03-15"
		},
		"price": {
			"currency": "USD",
			"season": "unknown",
			"sources": [],
			"checked": "2026-12-28"
		},
		"passes": ["Indy"],
		"part": 24,
		"cams": "https://powderridgepark.com/powder-ridge-webcam/"
	},
	{
		"id": "thunderridge",
		"name": "Thunder Ridge",
		"prov": "NY",
		"town": "Patterson",
		"region": "east",
		"lat": 41.50782,
		"lon": -73.58019,
		"baseLat": 41.5068,
		"baseLon": -73.5848,
		"top": 267,
		"base": 147,
		"runs": 16,
		"levels": {
			"easy": 7,
			"intermediate": 3,
			"advanced": 6
		},
		"mix": {
			"easy": .52,
			"intermediate": .16,
			"advanced": .32
		},
		"lifts": {
			"chair": 3,
			"carpet": 2
		},
		"longestRun": 739,
		"litRuns": 2,
		"site": "https://thunderridgeski.com/",
		"statusFeed": "none",
		"season": {
			"open": "12-01",
			"close": "04-01",
			"shut": "2026-12-28"
		},
		"price": {
			"currency": "USD",
			"season": "unknown",
			"sources": [],
			"checked": "2026-12-28"
		},
		"passes": [],
		"part": 24,
		"cams": "https://thunderridgeski.com/the-mountain/mountain-cam/"
	},
	{
		"id": "southington",
		"name": "Mount Southington",
		"prov": "CT",
		"town": null,
		"region": "appalachia",
		"lat": 41.58137,
		"lon": -72.92928,
		"baseLat": 41.58334,
		"baseLon": -72.92551,
		"top": 170,
		"base": 62,
		"runs": 11,
		"levels": {
			"easy": 4,
			"intermediate": 5,
			"advanced": 2
		},
		"mix": {
			"easy": .37,
			"intermediate": .43,
			"advanced": .2
		},
		"lifts": {
			"chair": 4,
			"surface": 1
		},
		"longestRun": 722,
		"litRuns": 12,
		"site": "https://mountsouthington.com/",
		"statusFeed": "none",
		"season": {
			"open": "12-12",
			"close": "03-15",
			"shut": "2026-12-28"
		},
		"price": {
			"currency": "USD",
			"season": "unknown",
			"sources": [],
			"checked": "2026-12-28"
		},
		"passes": [],
		"part": 24
	},
	{
		"id": "mohawk",
		"name": "Mohawk Mountain",
		"prov": "CT",
		"town": null,
		"region": "appalachia",
		"lat": 41.8351,
		"lon": -73.31025,
		"baseLat": 41.83866,
		"baseLon": -73.31424,
		"top": 456,
		"base": 279,
		"runs": 25,
		"levels": {
			"easy": 9,
			"intermediate": 10,
			"advanced": 6
		},
		"mix": {
			"easy": .33,
			"intermediate": .35,
			"advanced": .32
		},
		"lifts": {
			"chair": 5,
			"carpet": 1
		},
		"longestRun": 677,
		"litRuns": 0,
		"site": "https://www.mohawkmtn.com/",
		"statusFeed": "none",
		"season": {
			"open": "12-12",
			"close": "03-15",
			"shut": "2026-12-28"
		},
		"price": {
			"currency": "USD",
			"adult": 81,
			"season": "unknown",
			"sources": ["https://www.mohawkmtn.com/lift-passes/"],
			"checked": "2026-12-28",
			"weekday": 45
		},
		"passes": ["Indy"],
		"part": 24,
		"cams": "https://www.mohawkmtn.com/the-mountain/webcam/"
	},
	{
		"id": "sundown",
		"name": "Ski Sundown",
		"prov": "CT",
		"town": "Canton",
		"region": "appalachia",
		"lat": 41.88318,
		"lon": -72.94164,
		"baseLat": 41.88382,
		"baseLon": -72.9465,
		"top": 321,
		"base": 153,
		"runs": 16,
		"levels": {
			"easy": 8,
			"intermediate": 4,
			"advanced": 3,
			"expert": 1
		},
		"mix": {
			"easy": .42,
			"intermediate": .25,
			"advanced": .28,
			"expert": .06
		},
		"lifts": {
			"chair": 3,
			"carpet": 2
		},
		"longestRun": 839,
		"litRuns": 0,
		"site": "https://skisundown.com",
		"statusFeed": "none",
		"season": {
			"open": "12-12",
			"close": "03-15",
			"shut": "2026-12-28"
		},
		"price": {
			"currency": "USD",
			"adult": 79,
			"season": "2026-27",
			"sources": ["https://skisundown.com/the-mountain/tickets-season-passes/lift-tickets/"],
			"checked": "2026-12-28",
			"weekday": 70,
			"child": 69
		},
		"passes": [],
		"part": 24,
		"cams": "https://skisundown.com/the-mountain/mountain-information/#webcam"
	},
	{
		"id": "catamount",
		"name": "Catamount",
		"prov": "NY",
		"town": "Copake",
		"region": "east",
		"lat": 42.16566,
		"lon": -73.47733,
		"baseLat": 42.16955,
		"baseLon": -73.47879,
		"top": 575,
		"base": 284,
		"runs": 42,
		"levels": {
			"easy": 15,
			"intermediate": 17,
			"advanced": 6,
			"expert": 4
		},
		"mix": {
			"easy": .32,
			"intermediate": .46,
			"advanced": .13,
			"expert": .09
		},
		"lifts": {
			"chair": 5,
			"carpet": 2
		},
		"longestRun": 1302,
		"litRuns": 0,
		"site": "https://www.catamountski.com/",
		"statusFeed": "none",
		"season": {
			"open": "12-01",
			"close": "04-01",
			"shut": "2026-12-28"
		},
		"price": {
			"currency": "USD",
			"season": "unknown",
			"sources": [],
			"checked": "2026-12-28"
		},
		"passes": ["Indy"],
		"part": 24,
		"cams": "https://catamountski.com/plan"
	},
	{
		"id": "butternut",
		"name": "Ski Butternut",
		"prov": "MA",
		"town": "Great Barrington",
		"region": "appalachia",
		"lat": 42.17852,
		"lon": -73.31917,
		"baseLat": 42.18402,
		"baseLon": -73.32003,
		"top": 537,
		"base": 257,
		"runs": 20,
		"levels": {
			"easy": 6,
			"intermediate": 8,
			"advanced": 6
		},
		"mix": {
			"easy": .29,
			"intermediate": .46,
			"advanced": .24
		},
		"lifts": {
			"chair": 5,
			"carpet": 5
		},
		"longestRun": 1083,
		"litRuns": 0,
		"site": "https://skibutternut.com/",
		"statusFeed": "none",
		"season": {
			"open": "12-12",
			"close": "03-15",
			"shut": "2026-12-28"
		},
		"price": {
			"currency": "USD",
			"adult": 90,
			"season": "unknown",
			"sources": ["https://skibutternut.com/tickets-passes/lift-tickets"],
			"checked": "2026-12-28",
			"weekday": 40
		},
		"passes": [],
		"part": 24
	},
	{
		"id": "otisridge",
		"name": "Otis Ridge",
		"prov": "MA",
		"town": null,
		"region": "appalachia",
		"lat": 42.19501,
		"lon": -73.10095,
		"baseLat": 42.19611,
		"baseLon": -73.09781,
		"top": 474,
		"base": 379,
		"runs": 12,
		"levels": {
			"easy": 3,
			"intermediate": 4,
			"advanced": 2,
			"expert": 3
		},
		"mix": {
			"easy": .32,
			"intermediate": .29,
			"advanced": .21,
			"expert": .18
		},
		"lifts": {
			"chair": 1,
			"surface": 3
		},
		"longestRun": 563,
		"litRuns": 7,
		"site": "https://www.otisridge.com/",
		"statusFeed": "none",
		"season": {
			"open": "12-12",
			"close": "03-15"
		},
		"price": {
			"currency": "USD",
			"season": "unknown",
			"sources": [],
			"checked": "2026-12-28"
		},
		"passes": [],
		"part": 24
	},
	{
		"id": "bousquet",
		"name": "Bousquet Mountain",
		"prov": "MA",
		"town": "Lenox",
		"region": "appalachia",
		"lat": 42.41531,
		"lon": -73.27989,
		"baseLat": 42.41815,
		"baseLon": -73.2757,
		"top": 548,
		"base": 343,
		"runs": 19,
		"levels": {
			"easy": 4,
			"intermediate": 6,
			"advanced": 9
		},
		"mix": {
			"easy": .23,
			"intermediate": .3,
			"advanced": .47
		},
		"lifts": {
			"chair": 2,
			"carpet": 2
		},
		"longestRun": 778,
		"litRuns": 13,
		"site": "https://bousquetmountain.com/",
		"statusFeed": "none",
		"season": {
			"open": "12-12",
			"close": "03-15",
			"shut": "2026-12-28"
		},
		"price": {
			"currency": "USD",
			"season": "unknown",
			"sources": [],
			"checked": "2026-12-28"
		},
		"passes": ["Indy"],
		"part": 24,
		"cams": "https://bousquetmountain.com/live-cam/"
	},
	{
		"id": "wachusett",
		"name": "Wachusett Mountain",
		"prov": "MA",
		"town": null,
		"region": "appalachia",
		"lat": 42.49624,
		"lon": -71.88855,
		"baseLat": 42.50181,
		"baseLon": -71.88513,
		"top": 600,
		"base": 314,
		"runs": 25,
		"levels": {
			"easy": 4,
			"intermediate": 16,
			"advanced": 5
		},
		"mix": {
			"easy": .12,
			"intermediate": .73,
			"advanced": .15
		},
		"lifts": {
			"chair": 4,
			"carpet": 3
		},
		"longestRun": 1275,
		"litRuns": 22,
		"site": "https://www.wachusett.com/",
		"statusFeed": "none",
		"season": {
			"open": "12-12",
			"close": "03-15"
		},
		"price": {
			"currency": "USD",
			"adult": 119,
			"season": "2026-27",
			"sources": ["https://www.wachusett.com/2024-2025-rates-sessions/"],
			"checked": "2026-12-28",
			"weekday": 109
		},
		"passes": [],
		"part": 24,
		"cams": "https://www.wachusett.com/the-mountain/media-center/webcams/"
	},
	{
		"id": "jiminypeak",
		"name": "Jiminy Peak",
		"prov": "MA",
		"town": null,
		"region": "appalachia",
		"lat": 42.54933,
		"lon": -73.28473,
		"baseLat": 42.55513,
		"baseLon": -73.29118,
		"top": 724,
		"base": 383,
		"runs": 44,
		"levels": {
			"easy": 23,
			"intermediate": 7,
			"advanced": 13,
			"expert": 1
		},
		"mix": {
			"easy": .6,
			"intermediate": .12,
			"advanced": .26,
			"expert": .01
		},
		"lifts": {
			"chair": 7,
			"carpet": 1
		},
		"longestRun": 1917,
		"litRuns": 19,
		"site": "https://www.jiminypeak.com/",
		"statusFeed": "none",
		"season": {
			"open": "12-12",
			"close": "03-15"
		},
		"price": {
			"currency": "USD",
			"season": "unknown",
			"sources": [],
			"checked": "2026-12-28"
		},
		"passes": [],
		"part": 24
	},
	{
		"id": "berkshireeast",
		"name": "Berkshire East",
		"prov": "MA",
		"town": null,
		"region": "appalachia",
		"lat": 42.61746,
		"lon": -72.8733,
		"baseLat": 42.62027,
		"baseLon": -72.87849,
		"top": 466,
		"base": 185,
		"runs": 41,
		"levels": {
			"easy": 12,
			"intermediate": 16,
			"advanced": 11,
			"expert": 2
		},
		"mix": {
			"easy": .37,
			"intermediate": .37,
			"advanced": .23,
			"expert": .03
		},
		"lifts": {
			"chair": 4,
			"carpet": 2
		},
		"longestRun": 2295,
		"litRuns": 15,
		"site": "https://berkshireeast.com/",
		"statusFeed": "none",
		"season": {
			"open": "12-12",
			"close": "03-15"
		},
		"price": {
			"currency": "USD",
			"adult": 80,
			"season": "unknown",
			"sources": ["https://berkshireeast.com/winter/lift-tickets"],
			"checked": "2026-12-28",
			"weekday": 61
		},
		"passes": ["Indy"],
		"part": 25,
		"cams": "https://berkshireeast.com/winter/mountain-conditions#webcams"
	},
	{
		"id": "mountsnow",
		"name": "Mount Snow",
		"prov": "VT",
		"town": null,
		"region": "east",
		"lat": 42.96006,
		"lon": -72.90706,
		"baseLat": 42.96737,
		"baseLon": -72.89247,
		"top": 1094,
		"base": 590,
		"runs": 93,
		"levels": {
			"easy": 17,
			"intermediate": 54,
			"advanced": 17,
			"expert": 1,
			"unrated": 4
		},
		"mix": {
			"easy": .19,
			"intermediate": .64,
			"advanced": .17,
			"expert": .01
		},
		"lifts": {
			"chair": 13,
			"surface": 1,
			"carpet": 5
		},
		"longestRun": 3067,
		"litRuns": 0,
		"site": "https://www.mountsnow.com/",
		"statusFeed": "none",
		"season": {
			"open": "12-01",
			"close": "04-01"
		},
		"price": {
			"currency": "USD",
			"season": "unknown",
			"sources": [],
			"checked": "2026-12-28"
		},
		"passes": ["Epic"],
		"part": 25
	},
	{
		"id": "granitegorge",
		"name": "Granite Gorge",
		"prov": "NH",
		"town": "Roxbury",
		"region": "east",
		"lat": 42.96884,
		"lon": -72.21262,
		"baseLat": 42.97083,
		"baseLon": -72.21293,
		"top": 400,
		"base": 250,
		"runs": 16,
		"levels": {
			"easy": 6,
			"intermediate": 5,
			"advanced": 3,
			"expert": 2
		},
		"mix": {
			"easy": .38,
			"intermediate": .39,
			"advanced": .18,
			"expert": .06
		},
		"lifts": {
			"chair": 1,
			"surface": 1,
			"carpet": 1
		},
		"longestRun": 689,
		"litRuns": 0,
		"site": "https://granitegorge.com/",
		"statusFeed": "none",
		"season": {
			"open": "12-01",
			"close": "04-01"
		},
		"price": {
			"currency": "USD",
			"season": "unknown",
			"sources": [],
			"checked": "2026-12-28"
		},
		"passes": ["Indy"],
		"part": 25,
		"cams": "https://granitegorge.com/webcam/"
	},
	{
		"id": "crotchedride",
		"name": "Crotched Mountain",
		"prov": "NH",
		"town": "Bennington",
		"region": "east",
		"lat": 43.00766,
		"lon": -71.87895,
		"baseLat": 43.01129,
		"baseLon": -71.87746,
		"top": 584,
		"base": 316,
		"runs": 25,
		"levels": {
			"easy": 6,
			"intermediate": 7,
			"advanced": 9,
			"expert": 3
		},
		"mix": {
			"easy": .33,
			"intermediate": .33,
			"advanced": .23,
			"expert": .11
		},
		"lifts": {
			"chair": 4,
			"carpet": 1
		},
		"longestRun": 952,
		"litRuns": 25,
		"site": "https://www.crotchedmtn.com/",
		"statusFeed": "none",
		"season": {
			"open": "12-01",
			"close": "04-01"
		},
		"price": {
			"currency": "USD",
			"season": "unknown",
			"sources": [],
			"checked": "2026-12-28"
		},
		"passes": ["Epic"],
		"part": 25
	},
	{
		"id": "willard",
		"name": "Willard Mountain",
		"prov": "NY",
		"town": "Easton",
		"region": "east",
		"lat": 43.02132,
		"lon": -73.51995,
		"baseLat": 43.01988,
		"baseLon": -73.51571,
		"top": 420,
		"base": 286,
		"runs": 15,
		"levels": {
			"easy": 2,
			"intermediate": 6,
			"advanced": 6,
			"unrated": 1
		},
		"mix": {
			"easy": .28,
			"intermediate": .3,
			"advanced": .37,
			"unrated": .05
		},
		"lifts": {
			"chair": 2,
			"surface": 2,
			"carpet": 1
		},
		"longestRun": 908,
		"litRuns": 0,
		"site": "https://www.willardmountain.com/",
		"statusFeed": "none",
		"season": {
			"open": "12-01",
			"close": "04-01",
			"shut": "2026-12-28"
		},
		"price": {
			"currency": "USD",
			"adult": 65,
			"season": "unknown",
			"sources": ["https://www.willardmountain.com/day-night-tickets"],
			"checked": "2026-12-28",
			"child": 59
		},
		"passes": [],
		"part": 25
	},
	{
		"id": "stratton",
		"name": "Stratton",
		"prov": "VT",
		"town": "Stratton",
		"region": "east",
		"lat": 43.10123,
		"lon": -72.90763,
		"baseLat": 43.11347,
		"baseLon": -72.90883,
		"top": 1182,
		"base": 608,
		"runs": 123,
		"levels": {
			"easy": 41,
			"intermediate": 38,
			"advanced": 21,
			"expert": 21,
			"unrated": 2
		},
		"mix": {
			"easy": .39,
			"intermediate": .32,
			"advanced": .18,
			"expert": .11
		},
		"lifts": {
			"chair": 9,
			"gondola": 1,
			"surface": 1,
			"carpet": 4
		},
		"longestRun": 3240,
		"litRuns": 0,
		"site": "https://www.stratton.com/",
		"statusFeed": "runs",
		"season": {
			"open": "12-01",
			"close": "04-01"
		},
		"price": {
			"currency": "USD",
			"season": "unknown",
			"sources": [],
			"checked": "2026-12-28"
		},
		"passes": ["Ikon"],
		"part": 25
	},
	{
		"id": "patspeak",
		"name": "Pats Peak",
		"prov": "NH",
		"town": "Henniker",
		"region": "east",
		"lat": 43.1564,
		"lon": -71.79464,
		"baseLat": 43.16323,
		"baseLon": -71.79601,
		"top": 409,
		"base": 179,
		"runs": 37,
		"levels": {
			"easy": 13,
			"intermediate": 8,
			"advanced": 6,
			"expert": 10
		},
		"mix": {
			"easy": .57,
			"intermediate": .19,
			"advanced": .12,
			"expert": .12
		},
		"lifts": {
			"chair": 6,
			"surface": 3,
			"carpet": 2
		},
		"longestRun": 1049,
		"litRuns": 29,
		"site": "https://www.patspeak.com/",
		"statusFeed": "none",
		"season": {
			"open": "12-01",
			"close": "04-01"
		},
		"price": {
			"currency": "USD",
			"season": "unknown",
			"sources": [],
			"checked": "2026-12-28"
		},
		"passes": ["Indy"],
		"part": 25
	},
	{
		"id": "magicvt",
		"name": "Magic Mountain",
		"prov": "VT",
		"town": null,
		"region": "east",
		"lat": 43.19555,
		"lon": -72.76431,
		"baseLat": 43.2021,
		"baseLon": -72.77179,
		"top": 869,
		"base": 420,
		"runs": 52,
		"levels": {
			"easy": 11,
			"intermediate": 19,
			"advanced": 8,
			"expert": 14
		},
		"mix": {
			"easy": .31,
			"intermediate": .35,
			"advanced": .12,
			"expert": .21
		},
		"lifts": {
			"chair": 3,
			"surface": 2,
			"carpet": 1
		},
		"longestRun": 1795,
		"litRuns": 0,
		"site": "https://www.magicmtn.com",
		"statusFeed": "none",
		"season": {
			"open": "12-01",
			"close": "04-01"
		},
		"price": {
			"currency": "USD",
			"adult": 129,
			"season": "2026-27",
			"sources": ["https://www.magicmtn.com/lift-ticket-info"],
			"checked": "2026-12-28"
		},
		"passes": ["Indy"],
		"part": 25,
		"cams": "https://www.magicmtn.com/snow-report"
	},
	{
		"id": "bromleybromley",
		"name": "Bromley Mountain",
		"prov": "VT",
		"town": null,
		"region": "east",
		"lat": 43.22107,
		"lon": -72.93824,
		"baseLat": 43.21301,
		"baseLon": -72.93567,
		"top": 997,
		"base": 603,
		"runs": 47,
		"levels": {
			"easy": 14,
			"intermediate": 17,
			"advanced": 15,
			"expert": 1
		},
		"mix": {
			"easy": .28,
			"intermediate": .4,
			"advanced": .27,
			"unrated": .05
		},
		"lifts": {
			"chair": 6,
			"surface": 1,
			"carpet": 1
		},
		"longestRun": 1262,
		"litRuns": 0,
		"site": "https://www.bromley.com/",
		"statusFeed": "none",
		"season": {
			"open": "12-01",
			"close": "04-01"
		},
		"price": {
			"currency": "USD",
			"adult": 129,
			"season": "2026-27",
			"sources": ["https://bromley.com/lift-tickets"],
			"checked": "2026-12-28"
		},
		"passes": [],
		"part": 25,
		"cams": "https://bromley.com/webcams"
	},
	{
		"id": "westmountain",
		"name": "West Mountain",
		"prov": "NY",
		"town": "Queensbury",
		"region": "east",
		"lat": 43.28842,
		"lon": -73.73447,
		"baseLat": 43.28599,
		"baseLon": -73.72611,
		"top": 438,
		"base": 134,
		"runs": 25,
		"levels": {
			"easy": 8,
			"intermediate": 13,
			"advanced": 2,
			"expert": 2
		},
		"mix": {
			"easy": .33,
			"intermediate": .44,
			"advanced": .14,
			"expert": .1
		},
		"lifts": {
			"chair": 3,
			"carpet": 3
		},
		"longestRun": 1105,
		"litRuns": 0,
		"site": "https://westmountain.com/",
		"statusFeed": "none",
		"season": {
			"open": "01-02",
			"close": "04-01",
			"set": true
		},
		"price": {
			"currency": "USD",
			"adult": 74,
			"season": "2026-27",
			"sources": ["https://westmountain.com/lift-tickets/"],
			"checked": "2026-12-28",
			"child": 54
		},
		"passes": ["Indy"],
		"part": 25,
		"cams": "https://westmountain.com/trail-conditions/"
	},
	{
		"id": "sunapee",
		"name": "Mount Sunapee",
		"prov": "NH",
		"town": null,
		"region": "east",
		"lat": 43.32393,
		"lon": -72.07572,
		"baseLat": 43.3313,
		"baseLon": -72.07864,
		"top": 827,
		"base": 384,
		"runs": 76,
		"levels": {
			"easy": 19,
			"intermediate": 34,
			"advanced": 9,
			"expert": 14
		},
		"mix": {
			"easy": .2,
			"intermediate": .53,
			"advanced": .11,
			"expert": .16
		},
		"lifts": {
			"chair": 5,
			"surface": 2,
			"carpet": 3
		},
		"longestRun": 1724,
		"litRuns": 0,
		"site": "https://www.mountsunapee.com/",
		"statusFeed": "none",
		"season": {
			"open": "12-01",
			"close": "04-01"
		},
		"price": {
			"currency": "USD",
			"season": "unknown",
			"sources": [],
			"checked": "2026-12-28"
		},
		"passes": ["Epic"],
		"part": 25
	},
	{
		"id": "okemo",
		"name": "Okemo Mountain",
		"prov": "VT",
		"town": "Ludlow",
		"region": "east",
		"lat": 43.40727,
		"lon": -72.73328,
		"baseLat": 43.40163,
		"baseLon": -72.71618,
		"top": 1012,
		"base": 353,
		"runs": 130,
		"levels": {
			"easy": 42,
			"intermediate": 44,
			"advanced": 32,
			"expert": 10,
			"unrated": 2
		},
		"mix": {
			"easy": .33,
			"intermediate": .33,
			"advanced": .27,
			"expert": .07
		},
		"lifts": {
			"chair": 13,
			"surface": 1,
			"carpet": 5
		},
		"longestRun": 2227,
		"litRuns": 0,
		"site": "https://www.okemo.com",
		"statusFeed": "none",
		"season": {
			"open": "12-01",
			"close": "04-01"
		},
		"price": {
			"currency": "USD",
			"season": "unknown",
			"sources": [],
			"checked": "2026-12-28"
		},
		"passes": ["Epic"],
		"part": 25
	},
	{
		"id": "ragged",
		"name": "Ragged",
		"prov": "NH",
		"town": null,
		"region": "east",
		"lat": 43.47779,
		"lon": -71.84487,
		"baseLat": 43.48511,
		"baseLon": -71.84335,
		"top": 673,
		"base": 337,
		"runs": 53,
		"levels": {
			"easy": 16,
			"intermediate": 15,
			"advanced": 20,
			"expert": 2
		},
		"mix": {
			"easy": .33,
			"intermediate": .38,
			"advanced": .22,
			"unrated": .07
		},
		"lifts": {
			"chair": 3,
			"carpet": 2
		},
		"longestRun": 1212,
		"litRuns": 0,
		"site": "https://www.raggedmountainresort.com/",
		"statusFeed": "none",
		"season": {
			"open": "12-04",
			"close": "04-01"
		},
		"price": {
			"currency": "USD",
			"adult": 99,
			"season": "2026-27",
			"sources": ["https://www.raggedmountainresort.com/all-tickets/"],
			"checked": "2026-12-28",
			"weekday": 69,
			"child": 59
		},
		"passes": ["Indy"],
		"part": 26,
		"cams": "https://www.raggedmountainresort.com/mountain-report-cams/#mountain_cams"
	},
	{
		"id": "whaleback",
		"name": "Whaleback Mountain",
		"prov": "NH",
		"town": "Enfield",
		"region": "east",
		"lat": 43.59771,
		"lon": -72.18309,
		"baseLat": 43.60159,
		"baseLon": -72.18141,
		"top": 544,
		"base": 348,
		"runs": 32,
		"levels": {
			"easy": 8,
			"intermediate": 13,
			"advanced": 6,
			"expert": 5
		},
		"mix": {
			"easy": .4,
			"intermediate": .43,
			"advanced": .05,
			"expert": .11
		},
		"lifts": {
			"chair": 1,
			"surface": 3,
			"carpet": 1
		},
		"longestRun": 959,
		"litRuns": 23,
		"site": "https://www.whaleback.com/",
		"statusFeed": "none",
		"season": {
			"open": "12-01",
			"close": "04-01",
			"shut": "2026-12-28"
		},
		"price": {
			"currency": "USD",
			"season": "unknown",
			"sources": [],
			"checked": "2026-12-28"
		},
		"passes": ["Indy"],
		"part": 26
	},
	{
		"id": "killington",
		"name": "Killington",
		"prov": "VT",
		"town": null,
		"region": "east",
		"lat": 43.61129,
		"lon": -72.78887,
		"baseLat": 43.61456,
		"baseLon": -72.7568,
		"top": 1262,
		"base": 356,
		"runs": 157,
		"levels": {
			"easy": 33,
			"intermediate": 57,
			"advanced": 46,
			"expert": 21
		},
		"mix": {
			"easy": .33,
			"intermediate": .39,
			"advanced": .18,
			"expert": .1
		},
		"lifts": {
			"chair": 14,
			"gondola": 4,
			"surface": 1,
			"carpet": 3
		},
		"longestRun": 5861,
		"litRuns": 0,
		"site": "https://www.killington.com/",
		"statusFeed": "none",
		"season": {
			"open": "12-01",
			"close": "04-01"
		},
		"price": {
			"currency": "USD",
			"season": "unknown",
			"sources": [],
			"checked": "2026-12-28"
		},
		"passes": ["Ikon"],
		"part": 26,
		"cams": "https://killington.com/webcams"
	},
	{
		"id": "pico",
		"name": "Pico",
		"prov": "VT",
		"town": null,
		"region": "east",
		"lat": 43.65068,
		"lon": -72.84107,
		"baseLat": 43.66207,
		"baseLon": -72.84177,
		"top": 1199,
		"base": 610,
		"runs": 60,
		"levels": {
			"easy": 10,
			"intermediate": 26,
			"advanced": 22,
			"expert": 2
		},
		"mix": {
			"easy": .14,
			"intermediate": .51,
			"advanced": .32,
			"expert": .03
		},
		"lifts": {
			"chair": 5,
			"surface": 2
		},
		"longestRun": 2543,
		"litRuns": 0,
		"site": "https://www.picomountain.com/",
		"statusFeed": "none",
		"season": {
			"open": "12-01",
			"close": "04-01"
		},
		"price": {
			"currency": "USD",
			"season": "unknown",
			"sources": [],
			"checked": "2026-12-28"
		},
		"passes": ["Ikon"],
		"part": 26,
		"cams": "https://picomountain.com/webcams"
	},
	{
		"id": "quechee",
		"name": "Ski Quechee",
		"prov": "VT",
		"town": null,
		"region": "east",
		"lat": 43.66012,
		"lon": -72.44563,
		"baseLat": 43.6569,
		"baseLon": -72.44325,
		"top": 376,
		"base": 196,
		"runs": 14,
		"levels": {
			"easy": 2,
			"intermediate": 9,
			"advanced": 3
		},
		"mix": {
			"easy": .09,
			"intermediate": .7,
			"advanced": .21
		},
		"lifts": {
			"chair": 1,
			"surface": 2
		},
		"longestRun": 496,
		"litRuns": 0,
		"site": "https://quecheeclub.com/web/pages/skiquechee",
		"statusFeed": "none",
		"season": {
			"open": "12-01",
			"close": "04-01",
			"shut": "2026-12-28"
		},
		"price": {
			"currency": "USD",
			"season": "unknown",
			"sources": [],
			"checked": "2026-12-28"
		},
		"passes": [],
		"part": 26
	},
	{
		"id": "saskadenasix",
		"name": "Saskadena Six",
		"prov": "VT",
		"town": null,
		"region": "east",
		"lat": 43.66267,
		"lon": -72.54764,
		"baseLat": 43.6643,
		"baseLon": -72.54208,
		"top": 412,
		"base": 226,
		"runs": 28,
		"levels": {
			"easy": 4,
			"intermediate": 13,
			"advanced": 9,
			"expert": 2
		},
		"mix": {
			"easy": .25,
			"intermediate": .47,
			"advanced": .26,
			"expert": .02
		},
		"lifts": {
			"chair": 2,
			"surface": 1
		},
		"longestRun": 1320,
		"litRuns": 0,
		"site": "https://www.saskadenasix.com",
		"statusFeed": "none",
		"season": {
			"open": "12-01",
			"close": "04-01"
		},
		"price": {
			"currency": "USD",
			"adult": 119,
			"season": "2026-27",
			"sources": ["https://www.saskadenasix.com/winter/lift-tickets-passes"],
			"checked": "2026-12-28",
			"weekday": 109
		},
		"passes": ["Indy"],
		"part": 26
	},
	{
		"id": "tenney",
		"name": "Tenney",
		"prov": "NH",
		"town": "Groton",
		"region": "east",
		"lat": 43.74383,
		"lon": -71.77195,
		"baseLat": 43.74661,
		"baseLon": -71.76469,
		"top": 653,
		"base": 225,
		"runs": 53,
		"levels": {
			"easy": 11,
			"intermediate": 23,
			"advanced": 18,
			"expert": 1
		},
		"mix": {
			"easy": .21,
			"intermediate": .49,
			"advanced": .29,
			"expert": .01
		},
		"lifts": {
			"chair": 2,
			"surface": 2
		},
		"longestRun": 2161,
		"litRuns": 0,
		"site": "https://skitenney.com/",
		"statusFeed": "none",
		"season": {
			"open": "12-18",
			"close": "04-01"
		},
		"price": {
			"currency": "USD",
			"season": "unknown",
			"sources": [],
			"checked": "2026-12-28"
		},
		"passes": ["Indy"],
		"part": 26
	},
	{
		"id": "dartmouthskiway",
		"name": "Dartmouth Skiway",
		"prov": "NH",
		"town": null,
		"region": "east",
		"lat": 43.78402,
		"lon": -72.09655,
		"baseLat": 43.78995,
		"baseLon": -72.0997,
		"top": 580,
		"base": 286,
		"runs": 27,
		"levels": {
			"easy": 6,
			"intermediate": 14,
			"advanced": 7
		},
		"mix": {
			"easy": .24,
			"intermediate": .58,
			"advanced": .16,
			"unrated": .02
		},
		"lifts": {
			"chair": 2,
			"carpet": 2
		},
		"longestRun": 2476,
		"litRuns": 0,
		"site": "https://dartmouthskiway.com/",
		"statusFeed": "none",
		"season": {
			"open": "01-02",
			"close": "04-01",
			"set": true
		},
		"price": {
			"currency": "USD",
			"adult": 67,
			"season": "2026-27",
			"sources": ["https://dartmouthskiway.com/tickets/"],
			"checked": "2026-12-28",
			"child": 50
		},
		"passes": ["Indy"],
		"part": 26
	},
	{
		"id": "middleburycollegebowl",
		"name": "Middlebury Snowbowl",
		"prov": "VT",
		"town": null,
		"region": "east",
		"lat": 43.93264,
		"lon": -72.95506,
		"baseLat": 43.9401,
		"baseLon": -72.95737,
		"top": 811,
		"base": 520,
		"runs": 25,
		"levels": {
			"easy": 7,
			"intermediate": 5,
			"advanced": 13
		},
		"mix": {
			"easy": .34,
			"intermediate": .23,
			"advanced": .43
		},
		"lifts": {
			"chair": 3,
			"carpet": 1
		},
		"longestRun": 1636,
		"litRuns": 0,
		"site": "https://www.middleburysnowbowl.com/",
		"statusFeed": "none",
		"season": {
			"open": "12-01",
			"close": "04-01"
		},
		"price": {
			"currency": "USD",
			"adult": 78,
			"season": "unknown",
			"sources": ["https://middleburysnowbowl.com/lift-tickets/"],
			"checked": "2026-12-28",
			"weekday": 68
		},
		"passes": ["Indy"],
		"part": 26,
		"cams": "https://middleburysnowbowl.com/webcams/"
	},
	{
		"id": "sugarbush",
		"name": "Sugarbush",
		"prov": "VT",
		"town": null,
		"region": "east",
		"lat": 44.15237,
		"lon": -72.91127,
		"baseLat": 44.13757,
		"baseLon": -72.89436,
		"top": 1238,
		"base": 461,
		"runs": 133,
		"levels": {
			"easy": 26,
			"intermediate": 52,
			"advanced": 47,
			"expert": 8
		},
		"mix": {
			"easy": .17,
			"intermediate": .44,
			"advanced": .35,
			"expert": .05
		},
		"lifts": {
			"chair": 13,
			"surface": 3,
			"carpet": 2
		},
		"longestRun": 2627,
		"litRuns": 0,
		"site": "https://www.sugarbush.com/",
		"statusFeed": "runs",
		"season": {
			"open": "12-01",
			"close": "04-01"
		},
		"price": {
			"currency": "USD",
			"season": "unknown",
			"sources": [],
			"checked": "2026-12-28"
		},
		"passes": ["Ikon"],
		"part": 26,
		"cams": "https://www.sugarbush.com/mountain/webcams"
	},
	{
		"id": "cannon",
		"name": "Cannon Mountain",
		"prov": "NH",
		"town": null,
		"region": "east",
		"lat": 44.16851,
		"lon": -71.70202,
		"baseLat": 44.17873,
		"baseLon": -71.70478,
		"top": 1230,
		"base": 574,
		"runs": 100,
		"levels": {
			"easy": 16,
			"intermediate": 51,
			"advanced": 33
		},
		"mix": {
			"easy": .13,
			"intermediate": .48,
			"advanced": .38,
			"unrated": .01
		},
		"lifts": {
			"chair": 7,
			"surface": 2
		},
		"longestRun": 1450,
		"litRuns": 0,
		"site": "https://www.cannonmt.com/",
		"statusFeed": "none",
		"season": {
			"open": "12-01",
			"close": "04-01"
		},
		"price": {
			"currency": "USD",
			"adult": 119,
			"season": "2026-27",
			"sources": ["https://www.cannonmt.com/tickets"],
			"checked": "2026-12-28",
			"weekday": 104
		},
		"passes": ["Indy"],
		"part": 26,
		"cams": "https://www.cannonmt.com/webcam"
	},
	{
		"id": "madriverglen",
		"name": "Mad River Glen",
		"prov": "VT",
		"town": "Buels",
		"region": "east",
		"lat": 44.19752,
		"lon": -72.92452,
		"baseLat": 44.20267,
		"baseLon": -72.9178,
		"top": 1106,
		"base": 502,
		"runs": 65,
		"levels": {
			"easy": 15,
			"intermediate": 23,
			"advanced": 25,
			"unrated": 2
		},
		"mix": {
			"easy": .23,
			"intermediate": .36,
			"advanced": .38,
			"unrated": .04
		},
		"lifts": {
			"chair": 4,
			"surface": 1
		},
		"longestRun": 2095,
		"litRuns": 0,
		"site": "https://www.madriverglen.com",
		"statusFeed": "none",
		"season": {
			"open": "12-01",
			"close": "04-01"
		},
		"price": {
			"currency": "USD",
			"adult": 129,
			"season": "2026-27",
			"sources": ["https://www.madriverglen.com/lift-tickets/"],
			"checked": "2026-12-28",
			"child": 103
		},
		"passes": [],
		"part": 26,
		"cams": "https://www.madriverglen.com/live-web-cam/"
	},
	{
		"id": "boltonvalley",
		"name": "Bolton Valley",
		"prov": "VT",
		"town": null,
		"region": "east",
		"lat": 44.41655,
		"lon": -72.8472,
		"baseLat": 44.42035,
		"baseLon": -72.8501,
		"top": 949,
		"base": 476,
		"runs": 80,
		"levels": {
			"easy": 27,
			"intermediate": 27,
			"advanced": 21,
			"expert": 5
		},
		"mix": {
			"easy": .39,
			"intermediate": .31,
			"advanced": .25,
			"expert": .05
		},
		"lifts": {
			"chair": 5,
			"surface": 1
		},
		"longestRun": 1683,
		"litRuns": 5,
		"site": "https://www.boltonvalley.com",
		"statusFeed": "none",
		"season": {
			"open": "12-01",
			"close": "04-01"
		},
		"price": {
			"currency": "USD",
			"season": "unknown",
			"sources": [],
			"checked": "2026-12-28"
		},
		"passes": ["Indy"],
		"part": 27,
		"cams": "https://www.boltonvalley.com/the-resort/live-webcams/"
	},
	{
		"id": "stowe",
		"name": "Stowe",
		"prov": "VT",
		"town": "Cambridge",
		"region": "east",
		"lat": 44.52828,
		"lon": -72.7899,
		"baseLat": 44.53062,
		"baseLon": -72.78168,
		"top": 1112,
		"base": 400,
		"runs": 131,
		"levels": {
			"easy": 21,
			"intermediate": 73,
			"advanced": 17,
			"expert": 20
		},
		"mix": {
			"easy": .24,
			"intermediate": .55,
			"advanced": .11,
			"expert": .11
		},
		"lifts": {
			"chair": 8,
			"gondola": 2,
			"carpet": 2
		},
		"longestRun": 3449,
		"litRuns": 0,
		"site": "https://www.stowe.com",
		"statusFeed": "none",
		"season": {
			"open": "12-01",
			"close": "04-01"
		},
		"price": {
			"currency": "USD",
			"season": "unknown",
			"sources": [],
			"checked": "2026-12-28"
		},
		"passes": ["Epic"],
		"part": 27
	},
	{
		"id": "smugglersnotch",
		"name": "Smugglers' Notch",
		"prov": "VT",
		"town": "Cambridge",
		"region": "east",
		"lat": 44.57326,
		"lon": -72.77006,
		"baseLat": 44.58852,
		"baseLon": -72.78575,
		"top": 1112,
		"base": 340,
		"runs": 83,
		"levels": {
			"easy": 12,
			"intermediate": 45,
			"advanced": 20,
			"expert": 6
		},
		"mix": {
			"easy": .2,
			"intermediate": .57,
			"advanced": .18,
			"expert": .05
		},
		"lifts": {
			"chair": 6,
			"surface": 1,
			"carpet": 2
		},
		"longestRun": 2434,
		"litRuns": 0,
		"site": "https://www.smuggs.com/",
		"statusFeed": "none",
		"season": {
			"open": "12-01",
			"close": "04-01"
		},
		"price": {
			"currency": "USD",
			"adult": 129,
			"season": "2026-27",
			"sources": ["https://www.smuggs.com/tickets-passes/lift-tickets/"],
			"checked": "2026-12-28",
			"weekday": 89
		},
		"passes": ["Indy"],
		"part": 27,
		"cams": "https://www.smuggs.com/conditions-stats/web-cams/"
	},
	{
		"id": "burke",
		"name": "Burke",
		"prov": "VT",
		"town": "Burke",
		"region": "east",
		"lat": 44.58039,
		"lon": -71.90029,
		"baseLat": 44.58746,
		"baseLon": -71.91561,
		"top": 977,
		"base": 371,
		"runs": 57,
		"levels": {
			"easy": 6,
			"intermediate": 28,
			"advanced": 17,
			"expert": 5,
			"unrated": 1
		},
		"mix": {
			"easy": .17,
			"intermediate": .49,
			"advanced": .25,
			"expert": .09,
			"unrated": .01
		},
		"lifts": {
			"chair": 2,
			"surface": 2,
			"carpet": 1
		},
		"longestRun": 3100,
		"litRuns": 0,
		"site": "https://www.skiburke.com/",
		"statusFeed": "none",
		"season": {
			"open": "12-01",
			"close": "04-01"
		},
		"price": {
			"currency": "USD",
			"season": "unknown",
			"sources": [],
			"checked": "2026-12-28"
		},
		"passes": ["Indy"],
		"part": 27,
		"cams": "https://www.skiburke.com/webcams"
	},
	{
		"id": "jaypeak",
		"name": "Jay Peak",
		"prov": "VT",
		"town": "Richford",
		"region": "east",
		"lat": 44.92903,
		"lon": -72.51651,
		"baseLat": 44.93885,
		"baseLon": -72.5061,
		"top": 1165,
		"base": 561,
		"runs": 91,
		"levels": {
			"easy": 18,
			"intermediate": 34,
			"advanced": 37,
			"expert": 2
		},
		"mix": {
			"easy": .23,
			"intermediate": .43,
			"advanced": .34
		},
		"lifts": {
			"chair": 6,
			"gondola": 1,
			"carpet": 2
		},
		"longestRun": 2360,
		"litRuns": 0,
		"site": "https://jaypeakresort.com/",
		"statusFeed": "none",
		"season": {
			"open": "12-01",
			"close": "04-01"
		},
		"price": {
			"currency": "USD",
			"adult": 145,
			"season": "2026-27",
			"sources": ["https://jaypeakresort.com/skiing-riding/tickets-passes/202627-lift-tickets"],
			"checked": "2026-12-28",
			"weekday": 125
		},
		"passes": ["Indy"],
		"part": 27
	},
	{
		"id": "owlshead",
		"name": "Owl's Head",
		"prov": "QC",
		"town": "Mansonville",
		"region": "east",
		"lat": 45.07167,
		"lon": -72.29543,
		"baseLat": 45.07459,
		"baseLon": -72.29738,
		"top": 713,
		"base": 238,
		"runs": 35,
		"levels": {
			"easy": 11,
			"intermediate": 11,
			"advanced": 6,
			"expert": 7
		},
		"mix": {
			"easy": .27,
			"intermediate": .37,
			"advanced": .19,
			"expert": .17
		},
		"lifts": {
			"chair": 5,
			"carpet": 1
		},
		"longestRun": 1505,
		"litRuns": 0,
		"site": "https://www.owlshead.com",
		"statusFeed": "runs",
		"season": {
			"open": "12-19",
			"close": "03-25",
			"set": true
		},
		"price": {
			"currency": "CAD",
			"adult": 99,
			"season": "2026-27",
			"sources": ["https://owlshead.com/en/ski-rates-2/"],
			"checked": "2026-12-28",
			"weekday": 84
		},
		"passes": ["Indy"],
		"lidar": 1,
		"part": 27,
		"cams": "https://owlshead.com/webcams/"
	},
	{
		"id": "sutton",
		"name": "Mont Sutton",
		"prov": "QC",
		"town": "Sutton",
		"region": "east",
		"lat": 45.09489,
		"lon": -72.5586,
		"baseLat": 45.10493,
		"baseLon": -72.56499,
		"top": 851,
		"base": 397,
		"runs": 66,
		"levels": {
			"easy": 22,
			"intermediate": 23,
			"advanced": 12,
			"expert": 7,
			"unrated": 2
		},
		"mix": {
			"easy": .31,
			"intermediate": .39,
			"advanced": .17,
			"expert": .09,
			"unrated": .04
		},
		"lifts": { "chair": 9 },
		"longestRun": 3067,
		"litRuns": 0,
		"site": "https://www.montsutton.com",
		"statusFeed": "runs",
		"season": {
			"open": "12-19",
			"close": "04-12",
			"set": true
		},
		"price": {
			"currency": "CAD",
			"season": "unknown",
			"sources": [],
			"checked": "2026-12-28"
		},
		"passes": ["Indy"],
		"lidar": 1,
		"part": 27,
		"cams": "https://montsutton.com/conditions/"
	},
	{
		"id": "bromont",
		"name": "Bromont",
		"prov": "QC",
		"town": "Bromont",
		"region": "east",
		"lat": 45.29085,
		"lon": -72.63699,
		"baseLat": 45.30257,
		"baseLon": -72.63723,
		"top": 547,
		"base": 183,
		"runs": 118,
		"levels": {
			"easy": 34,
			"intermediate": 34,
			"advanced": 20,
			"expert": 30
		},
		"mix": {
			"easy": .41,
			"intermediate": .32,
			"advanced": .19,
			"expert": .08
		},
		"lifts": {
			"chair": 7,
			"gondola": 1,
			"carpet": 3
		},
		"longestRun": 2048,
		"litRuns": 67,
		"site": "https://www.bromontmontagne.com/",
		"statusFeed": "none",
		"season": {
			"open": "12-11",
			"close": "04-12",
			"set": true
		},
		"price": {
			"currency": "CAD",
			"adult": 142,
			"season": "2026-27",
			"sources": ["https://www.bromontmontagne.com/billets-ski/"],
			"checked": "2026-12-28"
		},
		"passes": ["Mountain Collective"],
		"lidar": 1,
		"statusNote": "This hill's terms ask apps not to reuse its report, so we link to it instead.",
		"part": 27,
		"cams": "https://www.bromontmontagne.com/webcams/"
	},
	{
		"id": "orford",
		"name": "Mont Orford",
		"prov": "QC",
		"town": "Orford",
		"region": "east",
		"lat": 45.31523,
		"lon": -72.22668,
		"baseLat": 45.311,
		"baseLon": -72.21,
		"top": 837,
		"base": 316,
		"runs": 62,
		"levels": {
			"easy": 23,
			"intermediate": 15,
			"advanced": 9,
			"expert": 15
		},
		"mix": {
			"easy": .32,
			"intermediate": .31,
			"advanced": .12,
			"expert": .25
		},
		"lifts": {
			"chair": 5,
			"carpet": 3
		},
		"longestRun": 2186,
		"litRuns": 0,
		"site": "https://montorford.com/",
		"statusFeed": "runs",
		"season": {
			"open": "12-11",
			"close": "04-12",
			"set": true
		},
		"price": {
			"currency": "CAD",
			"adult": 99,
			"season": "2026-27",
			"sources": ["https://montorford.com/fr-ca/hiver/ski-alpin/tarifs-journaliers-ski-alpin"],
			"checked": "2026-12-28",
			"weekday": 89,
			"child": 63
		},
		"passes": [],
		"lidar": 1,
		"part": 27,
		"cams": "https://montorford.com/fr-ca/hiver/services/cameras/"
	},
	{
		"id": "saintbruno",
		"name": "Ski Saint-Bruno",
		"prov": "QC",
		"town": "Saint-Bruno-de-Montarville",
		"region": "east",
		"lat": 45.55566,
		"lon": -73.33223,
		"baseLat": 45.5588,
		"baseLon": -73.33737,
		"top": 181,
		"base": 46,
		"runs": 16,
		"levels": {
			"easy": 7,
			"intermediate": 3,
			"advanced": 4,
			"expert": 2
		},
		"mix": {
			"easy": .47,
			"intermediate": .17,
			"advanced": .28,
			"expert": .07
		},
		"lifts": {
			"chair": 4,
			"carpet": 3
		},
		"longestRun": 708,
		"litRuns": 0,
		"site": "https://skisaintbruno.ca/",
		"statusFeed": "none",
		"season": {
			"open": "11-25",
			"close": "04-12"
		},
		"price": {
			"currency": "CAD",
			"season": "unknown",
			"sources": [],
			"checked": "2026-12-28"
		},
		"passes": ["Indy"],
		"lidar": 1,
		"part": 27,
		"cams": "https://skisaintbruno.ca/webcams/"
	},
	{
		"id": "montgleason",
		"name": "Mont Gleason",
		"prov": "QC",
		"town": "Tingwick",
		"region": "east",
		"lat": 45.92782,
		"lon": -71.95641,
		"baseLat": 45.92986,
		"baseLon": -71.96273,
		"top": 347,
		"base": 160,
		"runs": 21,
		"levels": {
			"easy": 2,
			"intermediate": 14,
			"advanced": 5
		},
		"mix": {
			"easy": .33,
			"intermediate": .46,
			"advanced": .21
		},
		"lifts": {
			"chair": 3,
			"surface": 1,
			"carpet": 1
		},
		"longestRun": 1429,
		"litRuns": 4,
		"site": "https://www.montgleason.ca/",
		"statusFeed": "none",
		"season": {
			"open": "12-22",
			"close": "04-12",
			"set": true
		},
		"price": {
			"currency": "CAD",
			"adult": 66.03,
			"season": "unknown",
			"sources": ["https://www.montgleason.ca/billets/tarifs-journaliers/"],
			"checked": "2026-12-28",
			"child": 46.31
		},
		"passes": ["Indy"],
		"lidar": 1,
		"part": 27
	},
	{
		"id": "latuque",
		"name": "Ski La Tuque",
		"prov": "QC",
		"town": "La Tuque",
		"region": "east",
		"lat": 47.43252,
		"lon": -72.77279,
		"baseLat": 47.43432,
		"baseLon": -72.77622,
		"top": 312,
		"base": 170,
		"runs": 17,
		"levels": {
			"easy": 5,
			"intermediate": 8,
			"advanced": 4
		},
		"mix": {
			"easy": .37,
			"intermediate": .38,
			"advanced": .24,
			"unrated": .02
		},
		"lifts": {
			"chair": 1,
			"surface": 1,
			"carpet": 1
		},
		"longestRun": 790,
		"litRuns": 8,
		"site": "https://www.ville.latuque.qc.ca/fr/loisirs-et-culture/ski-la-tuque/informations-generales",
		"statusFeed": "none",
		"season": {
			"open": "01-02",
			"close": "04-12",
			"set": true
		},
		"price": {
			"currency": "CAD",
			"season": "unknown",
			"sources": [],
			"checked": "2026-12-28"
		},
		"passes": [],
		"lidar": 1,
		"part": 27
	},
	{
		"id": "bluehills",
		"name": "Blue Hills",
		"prov": "MA",
		"town": "Milton",
		"region": "appalachia",
		"lat": 42.21519,
		"lon": -71.11716,
		"baseLat": 42.21473,
		"baseLon": -71.11904,
		"top": 176,
		"base": 82,
		"runs": 13,
		"levels": {
			"easy": 5,
			"intermediate": 4,
			"advanced": 4
		},
		"mix": {
			"easy": .24,
			"intermediate": .42,
			"advanced": .34
		},
		"lifts": {
			"chair": 1,
			"carpet": 3
		},
		"longestRun": 579,
		"litRuns": 4,
		"site": "https://www.bluehillsboston.com/",
		"statusFeed": "none",
		"season": {
			"open": "12-12",
			"close": "03-15",
			"shut": "2026-12-28"
		},
		"price": {
			"currency": "USD",
			"season": "unknown",
			"sources": [],
			"checked": "2026-12-28"
		},
		"passes": [],
		"part": 28
	},
	{
		"id": "gunstock",
		"name": "Gunstock",
		"prov": "NH",
		"town": null,
		"region": "east",
		"lat": 43.53427,
		"lon": -71.3694,
		"baseLat": 43.54058,
		"baseLon": -71.36608,
		"top": 683,
		"base": 287,
		"runs": 51,
		"levels": {
			"easy": 8,
			"intermediate": 27,
			"advanced": 15,
			"expert": 1
		},
		"mix": {
			"easy": .1,
			"intermediate": .57,
			"advanced": .3,
			"expert": .02,
			"unrated": .02
		},
		"lifts": {
			"chair": 5,
			"carpet": 1
		},
		"longestRun": 1381,
		"litRuns": 62,
		"site": "https://www.gunstock.com/",
		"statusFeed": "none",
		"season": {
			"open": "12-01",
			"close": "04-01"
		},
		"price": {
			"currency": "USD",
			"adult": 114,
			"season": "2026-27",
			"sources": ["https://www.gunstock.com/winter/tickets-passes/"],
			"checked": "2026-12-28",
			"weekday": 99
		},
		"passes": [],
		"part": 28,
		"cams": "https://www.gunstock.com/discover/webcams/"
	},
	{
		"id": "kingpine",
		"name": "King Pine",
		"prov": "NH",
		"town": "Eaton",
		"region": "east",
		"lat": 43.87167,
		"lon": -71.09076,
		"baseLat": 43.86679,
		"baseLon": -71.0901,
		"top": 242,
		"base": 143,
		"runs": 17,
		"levels": {
			"easy": 7,
			"intermediate": 6,
			"advanced": 2,
			"expert": 2
		},
		"mix": {
			"easy": .5,
			"intermediate": .32,
			"advanced": .08,
			"expert": .1
		},
		"lifts": {
			"chair": 3,
			"surface": 1
		},
		"longestRun": 684,
		"litRuns": 0,
		"site": "https://www.kingpine.com",
		"statusFeed": "none",
		"season": {
			"open": "12-17",
			"close": "03-28"
		},
		"price": {
			"currency": "USD",
			"adult": 87,
			"season": "2026-27",
			"sources": ["https://www.kingpine.com/tickets-passes/ticket-rates/"],
			"checked": "2026-12-28",
			"weekday": 57
		},
		"passes": ["Indy"],
		"part": 28,
		"cams": "https://www.kingpine.com/the-mountain/live-camera/"
	},
	{
		"id": "watervillevalley",
		"name": "Waterville Valley",
		"prov": "NH",
		"town": null,
		"region": "east",
		"lat": 43.96045,
		"lon": -71.5407,
		"baseLat": 43.96434,
		"baseLon": -71.52594,
		"top": 1160,
		"base": 556,
		"runs": 69,
		"levels": {
			"easy": 10,
			"intermediate": 37,
			"advanced": 20,
			"expert": 2
		},
		"mix": {
			"easy": .14,
			"intermediate": .52,
			"advanced": .3,
			"expert": .04
		},
		"lifts": {
			"chair": 6,
			"surface": 4
		},
		"longestRun": 1106,
		"litRuns": 0,
		"site": "https://www.waterville.com/",
		"statusFeed": "none",
		"season": {
			"open": "12-01",
			"close": "04-01"
		},
		"price": {
			"currency": "USD",
			"adult": 149,
			"season": "2026-27",
			"sources": ["https://www.waterville.com/lift-tickets"],
			"checked": "2026-12-28",
			"child": 129
		},
		"passes": ["Indy"],
		"part": 28
	},
	{
		"id": "loon",
		"name": "Loon",
		"prov": "NH",
		"town": "Lincoln",
		"region": "east",
		"lat": 44.04571,
		"lon": -71.63949,
		"baseLat": 44.0554,
		"baseLon": -71.63422,
		"top": 928,
		"base": 262,
		"runs": 78,
		"levels": {
			"easy": 17,
			"intermediate": 38,
			"advanced": 22,
			"expert": 1
		},
		"mix": {
			"easy": .22,
			"intermediate": .52,
			"advanced": .23,
			"expert": .03
		},
		"lifts": {
			"chair": 10,
			"gondola": 1,
			"carpet": 1
		},
		"longestRun": 2434,
		"litRuns": 0,
		"site": "https://www.loonmtn.com/",
		"statusFeed": "none",
		"season": {
			"open": "12-01",
			"close": "04-01"
		},
		"price": {
			"currency": "USD",
			"season": "unknown",
			"sources": [],
			"checked": "2026-12-28"
		},
		"passes": ["Ikon"],
		"part": 28,
		"cams": "https://www.loonmtn.com/mountain-report"
	},
	{
		"id": "pleasant",
		"name": "Pleasant Mountain",
		"prov": "ME",
		"town": "Bridgton",
		"region": "east",
		"lat": 44.05255,
		"lon": -70.81552,
		"baseLat": 44.05794,
		"baseLon": -70.81471,
		"top": 538,
		"base": 160,
		"runs": 44,
		"levels": {
			"easy": 5,
			"intermediate": 24,
			"advanced": 11,
			"expert": 4
		},
		"mix": {
			"easy": .16,
			"intermediate": .56,
			"advanced": .22,
			"expert": .06
		},
		"lifts": {
			"chair": 4,
			"carpet": 1
		},
		"longestRun": 898,
		"litRuns": 20,
		"site": "https://www.pleasantmountain.com",
		"statusFeed": "none",
		"season": {
			"open": "12-01",
			"close": "04-01"
		},
		"price": {
			"currency": "USD",
			"season": "unknown",
			"sources": [],
			"checked": "2026-12-28"
		},
		"passes": [],
		"part": 28
	},
	{
		"id": "cranmore",
		"name": "Cranmore",
		"prov": "NH",
		"town": "Conway",
		"region": "east",
		"lat": 44.05702,
		"lon": -71.09912,
		"baseLat": 44.0575,
		"baseLon": -71.10925,
		"top": 509,
		"base": 166,
		"runs": 55,
		"levels": {
			"easy": 16,
			"intermediate": 24,
			"advanced": 15
		},
		"mix": {
			"easy": .27,
			"intermediate": .48,
			"advanced": .25
		},
		"lifts": {
			"chair": 5,
			"carpet": 3
		},
		"longestRun": 1011,
		"litRuns": 7,
		"site": "https://cranmore.com/",
		"statusFeed": "none",
		"season": {
			"open": "12-01",
			"close": "04-01"
		},
		"price": {
			"currency": "USD",
			"adult": 134,
			"season": "2026-27",
			"sources": ["https://cranmore.com/tickets"],
			"checked": "2026-12-28",
			"weekday": 104,
			"child": 114
		},
		"passes": [],
		"part": 28,
		"cams": "https://cranmore.com/cams"
	},
	{
		"id": "attitash",
		"name": "Attitash",
		"prov": "NH",
		"town": "Bartlett",
		"region": "east",
		"lat": 44.07382,
		"lon": -71.23547,
		"baseLat": 44.08239,
		"baseLon": -71.23117,
		"top": 695,
		"base": 190,
		"runs": 74,
		"levels": {
			"easy": 16,
			"intermediate": 37,
			"advanced": 21
		},
		"mix": {
			"easy": .2,
			"intermediate": .54,
			"advanced": .26
		},
		"lifts": {
			"chair": 7,
			"carpet": 1
		},
		"longestRun": 2152,
		"litRuns": 1,
		"site": "https://www.attitash.com/",
		"statusFeed": "none",
		"season": {
			"open": "12-01",
			"close": "04-01"
		},
		"price": {
			"currency": "USD",
			"season": "unknown",
			"sources": [],
			"checked": "2026-12-28"
		},
		"passes": ["Epic"],
		"part": 28
	},
	{
		"id": "black",
		"name": "Black Mountain",
		"prov": "NH",
		"town": null,
		"region": "east",
		"lat": 44.17238,
		"lon": -71.16494,
		"baseLat": 44.16582,
		"baseLon": -71.16657,
		"top": 686,
		"base": 376,
		"runs": 63,
		"levels": {
			"easy": 19,
			"intermediate": 20,
			"advanced": 19,
			"expert": 5
		},
		"mix": {
			"easy": .35,
			"intermediate": .27,
			"advanced": .31,
			"expert": .07
		},
		"lifts": {
			"chair": 2,
			"surface": 3
		},
		"longestRun": 896,
		"litRuns": 0,
		"site": "https://www.blackmt.com",
		"statusFeed": "none",
		"season": {
			"open": "12-01",
			"close": "04-01"
		},
		"price": {
			"currency": "USD",
			"season": "unknown",
			"sources": [],
			"checked": "2026-12-28"
		},
		"passes": ["Indy"],
		"part": 28
	},
	{
		"id": "brettonwoods",
		"name": "Bretton Woods",
		"prov": "NH",
		"town": "Bethlehem",
		"region": "east",
		"lat": 44.25093,
		"lon": -71.46864,
		"baseLat": 44.25969,
		"baseLon": -71.46169,
		"top": 912,
		"base": 487,
		"runs": 97,
		"levels": {
			"easy": 23,
			"intermediate": 33,
			"advanced": 25,
			"expert": 16
		},
		"mix": {
			"easy": .26,
			"intermediate": .44,
			"advanced": .2,
			"expert": .1
		},
		"lifts": {
			"chair": 5,
			"gondola": 1,
			"surface": 1,
			"carpet": 1
		},
		"longestRun": 2405,
		"litRuns": 2,
		"site": "https://www.brettonwoods.com/experiences/alpine-ski/",
		"statusFeed": "none",
		"season": {
			"open": "12-01",
			"close": "04-01"
		},
		"price": {
			"currency": "USD",
			"season": "unknown",
			"sources": [],
			"checked": "2026-12-28"
		},
		"passes": [],
		"part": 28,
		"cams": "https://www.brettonwoods.com/live-cam-forecast/"
	},
	{
		"id": "wildcat",
		"name": "Wildcat Mountain",
		"prov": "NH",
		"town": "Beans",
		"region": "east",
		"lat": 44.25725,
		"lon": -71.23223,
		"baseLat": 44.26441,
		"baseLon": -71.23673,
		"top": 1210,
		"base": 592,
		"runs": 48,
		"levels": {
			"easy": 9,
			"intermediate": 22,
			"advanced": 17
		},
		"mix": {
			"easy": .29,
			"intermediate": .48,
			"advanced": .23
		},
		"lifts": { "chair": 4 },
		"longestRun": 1741,
		"litRuns": 0,
		"site": "https://www.skiwildcat.com/",
		"statusFeed": "none",
		"season": {
			"open": "12-05",
			"close": "04-01"
		},
		"price": {
			"currency": "USD",
			"season": "unknown",
			"sources": [],
			"checked": "2026-12-28"
		},
		"passes": ["Epic"],
		"part": 28
	},
	{
		"id": "abram",
		"name": "Mount Abram",
		"prov": "ME",
		"town": null,
		"region": "east",
		"lat": 44.37581,
		"lon": -70.71199,
		"baseLat": 44.37947,
		"baseLon": -70.70604,
		"top": 606,
		"base": 290,
		"runs": 50,
		"levels": {
			"easy": 10,
			"intermediate": 24,
			"advanced": 10,
			"expert": 6
		},
		"mix": {
			"easy": .27,
			"intermediate": .48,
			"advanced": .18,
			"expert": .08
		},
		"lifts": {
			"chair": 2,
			"surface": 2,
			"carpet": 1
		},
		"longestRun": 1166,
		"litRuns": 0,
		"site": "https://www.mtabram.com/",
		"statusFeed": "none",
		"season": {
			"open": "12-26",
			"close": "04-01",
			"shut": "2026-12-28"
		},
		"price": {
			"currency": "USD",
			"season": "unknown",
			"sources": [],
			"checked": "2026-12-28"
		},
		"passes": ["Indy"],
		"part": 28
	},
	{
		"id": "sundayriver",
		"name": "Sunday River",
		"prov": "ME",
		"town": "North Oxford",
		"region": "east",
		"lat": 44.47472,
		"lon": -70.87787,
		"baseLat": 44.47382,
		"baseLon": -70.85831,
		"top": 955,
		"base": 250,
		"runs": 136,
		"levels": {
			"easy": 48,
			"intermediate": 43,
			"advanced": 22,
			"expert": 22,
			"unrated": 1
		},
		"mix": {
			"easy": .37,
			"intermediate": .3,
			"advanced": .15,
			"expert": .17
		},
		"lifts": {
			"chair": 15,
			"gondola": 1,
			"surface": 1,
			"carpet": 2
		},
		"longestRun": 2350,
		"litRuns": 9,
		"site": "https://www.sundayriver.com/",
		"statusFeed": "none",
		"season": {
			"open": "11-25",
			"close": "04-01"
		},
		"price": {
			"currency": "USD",
			"season": "unknown",
			"sources": [],
			"checked": "2026-12-28"
		},
		"passes": ["Ikon", "Mountain Collective"],
		"part": 29
	},
	{
		"id": "blackmaine",
		"name": "Black Mountain of Maine",
		"prov": "ME",
		"town": "Rumford",
		"region": "east",
		"lat": 44.58018,
		"lon": -70.62236,
		"baseLat": 44.57743,
		"baseLon": -70.61436,
		"top": 616,
		"base": 298,
		"runs": 22,
		"levels": {
			"easy": 4,
			"intermediate": 7,
			"advanced": 9,
			"expert": 2
		},
		"mix": {
			"easy": .09,
			"intermediate": .35,
			"advanced": .39,
			"expert": .09,
			"unrated": .09
		},
		"lifts": {
			"chair": 2,
			"surface": 1
		},
		"longestRun": 2047,
		"litRuns": 0,
		"site": "https://www.skiblackmountain.org/",
		"statusFeed": "none",
		"season": {
			"open": "01-01",
			"close": "04-01",
			"set": true,
			"days": [
				0,
				4,
				5,
				6
			]
		},
		"price": {
			"currency": "USD",
			"adult": 70,
			"season": "2026-27",
			"sources": ["https://skiblackmountain.org/tickets-passes-2026"],
			"checked": "2026-12-28",
			"weekday": 35,
			"child": 60
		},
		"passes": ["Indy"],
		"part": 29
	},
	{
		"id": "saddleback",
		"name": "Saddleback Mountain",
		"prov": "ME",
		"town": "Dallas",
		"region": "east",
		"lat": 44.94234,
		"lon": -70.52157,
		"baseLat": 44.95231,
		"baseLon": -70.53189,
		"top": 1218,
		"base": 655,
		"runs": 67,
		"levels": {
			"easy": 24,
			"intermediate": 19,
			"advanced": 18,
			"expert": 6
		},
		"mix": {
			"easy": .28,
			"intermediate": .37,
			"advanced": .27,
			"expert": .07
		},
		"lifts": {
			"chair": 4,
			"surface": 1
		},
		"longestRun": 1644,
		"litRuns": 0,
		"site": "https://www.saddlebackmaine.com/",
		"statusFeed": "none",
		"season": {
			"open": "12-01",
			"close": "04-01"
		},
		"price": {
			"currency": "USD",
			"adult": 140,
			"season": "2026-27",
			"sources": ["https://www.saddlebackmaine.com/lift-tickets/"],
			"checked": "2026-12-28",
			"child": 99
		},
		"passes": ["Indy"],
		"part": 29,
		"cams": "https://www.saddlebackmaine.com/webcams/"
	},
	{
		"id": "montadstock",
		"name": "Mont Adstock",
		"prov": "QC",
		"town": "Adstock",
		"region": "east",
		"lat": 46.03107,
		"lon": -71.19263,
		"baseLat": 46.0294,
		"baseLon": -71.18862,
		"top": 647,
		"base": 420,
		"runs": 24,
		"levels": {
			"easy": 5,
			"intermediate": 2,
			"advanced": 8,
			"expert": 9
		},
		"mix": {
			"easy": .27,
			"intermediate": .12,
			"advanced": .29,
			"expert": .32
		},
		"lifts": { "chair": 1 },
		"longestRun": 994,
		"litRuns": 0,
		"site": "https://montadstock.ca/",
		"statusFeed": "none",
		"season": {
			"open": "12-05",
			"close": "04-12",
			"set": true
		},
		"price": {
			"currency": "CAD",
			"adult": 67,
			"season": "2026-27",
			"sources": ["https://montadstock.ca/tarifs-et-abonnements/"],
			"checked": "2026-12-28",
			"child": 43
		},
		"passes": [],
		"lidar": 1,
		"part": 29
	},
	{
		"id": "montorignal",
		"name": "Mont Orignal",
		"prov": "QC",
		"town": "Lac-Etchemin",
		"region": "east",
		"lat": 46.41164,
		"lon": -70.58853,
		"baseLat": 46.41135,
		"baseLon": -70.58102,
		"top": 595,
		"base": 361,
		"runs": 14,
		"levels": {
			"easy": 4,
			"intermediate": 3,
			"advanced": 5,
			"expert": 2
		},
		"mix": {
			"easy": .32,
			"intermediate": .28,
			"advanced": .32,
			"expert": .07
		},
		"lifts": {
			"chair": 1,
			"surface": 2
		},
		"longestRun": 1462,
		"litRuns": 8,
		"site": "https://www.montorignal.com",
		"statusFeed": "none",
		"season": {
			"open": "12-26",
			"close": "04-12",
			"set": true
		},
		"price": {
			"currency": "CAD",
			"season": "unknown",
			"sources": [],
			"checked": "2026-12-28"
		},
		"passes": [],
		"lidar": 1,
		"part": 29
	},
	{
		"id": "lerelais",
		"name": "Le Relais",
		"prov": "QC",
		"town": "Lac-Beauport",
		"region": "east",
		"lat": 46.93488,
		"lon": -71.29717,
		"baseLat": 46.94071,
		"baseLon": -71.29992,
		"top": 427,
		"base": 206,
		"runs": 34,
		"levels": {
			"easy": 16,
			"intermediate": 6,
			"advanced": 8,
			"expert": 4
		},
		"mix": {
			"easy": .47,
			"intermediate": .22,
			"advanced": .22,
			"expert": .09
		},
		"lifts": {
			"chair": 2,
			"surface": 2,
			"carpet": 3
		},
		"longestRun": 1744,
		"litRuns": 21,
		"site": "https://www.skirelais.com/",
		"statusFeed": "none",
		"season": {
			"open": "12-18",
			"close": "04-12",
			"set": true
		},
		"price": {
			"currency": "CAD",
			"adult": 72,
			"season": "2026-27",
			"sources": ["https://www.skirelais.com/en/winter/rates/"],
			"checked": "2026-12-28",
			"child": 47
		},
		"passes": ["Indy"],
		"lidar": 1,
		"part": 29
	},
	{
		"id": "stoneham",
		"name": "Stoneham",
		"prov": "QC",
		"town": "Stoneham",
		"region": "east",
		"lat": 47.03027,
		"lon": -71.39482,
		"baseLat": 47.02795,
		"baseLon": -71.38469,
		"top": 592,
		"base": 250,
		"runs": 46,
		"levels": {
			"easy": 9,
			"intermediate": 13,
			"advanced": 17,
			"expert": 7
		},
		"mix": {
			"easy": .24,
			"intermediate": .27,
			"advanced": .29,
			"expert": .2
		},
		"lifts": {
			"chair": 4,
			"carpet": 2
		},
		"longestRun": 2470,
		"litRuns": 33,
		"site": "https://ski-stoneham.com/fr-ca/accueil.aspx",
		"statusFeed": "none",
		"season": {
			"open": "12-11",
			"close": "04-12",
			"set": true
		},
		"price": {
			"currency": "CAD",
			"season": "unknown",
			"sources": [],
			"checked": "2026-12-28"
		},
		"passes": ["Epic"],
		"lidar": 1,
		"part": 29
	},
	{
		"id": "montsainteanne",
		"name": "Mont-Sainte-Anne",
		"prov": "QC",
		"town": "Beaupré",
		"region": "east",
		"lat": 47.0874,
		"lon": -70.92602,
		"baseLat": 47.07563,
		"baseLon": -70.90708,
		"top": 803,
		"base": 178,
		"runs": 77,
		"levels": {
			"easy": 15,
			"intermediate": 36,
			"advanced": 15,
			"expert": 10,
			"unrated": 1
		},
		"mix": {
			"easy": .24,
			"intermediate": .47,
			"advanced": .16,
			"expert": .13,
			"unrated": .01
		},
		"lifts": {
			"chair": 4,
			"gondola": 1,
			"surface": 2,
			"carpet": 2
		},
		"longestRun": 5215,
		"litRuns": 19,
		"site": "https://mont-sainte-anne.com/",
		"statusFeed": "none",
		"season": {
			"open": "12-19",
			"close": "04-12",
			"set": true
		},
		"price": {
			"currency": "CAD",
			"season": "unknown",
			"sources": [],
			"checked": "2026-12-28"
		},
		"passes": ["Epic"],
		"lidar": 1,
		"part": 29
	},
	{
		"id": "lemassif",
		"name": "Le Massif de Charlevoix",
		"prov": "QC",
		"town": "Petite-Rivière-Saint-François",
		"region": "east",
		"lat": 47.27986,
		"lon": -70.59448,
		"baseLat": 47.27469,
		"baseLon": -70.57483,
		"top": 792,
		"base": 38,
		"runs": 63,
		"levels": {
			"easy": 10,
			"intermediate": 21,
			"advanced": 20,
			"expert": 6,
			"unrated": 6
		},
		"mix": {
			"easy": .2,
			"intermediate": .36,
			"advanced": .27,
			"expert": .1,
			"unrated": .08
		},
		"lifts": {
			"chair": 3,
			"gondola": 1,
			"surface": 2,
			"carpet": 3
		},
		"longestRun": 2950,
		"litRuns": 0,
		"site": "https://www.lemassif.com/",
		"statusFeed": "runs",
		"season": {
			"open": "12-05",
			"close": "04-12",
			"set": true
		},
		"price": {
			"currency": "CAD",
			"season": "unknown",
			"sources": [],
			"checked": "2026-12-28"
		},
		"passes": ["Ikon", "Mountain Collective"],
		"lidar": 1,
		"part": 29,
		"cams": "https://www.lemassif.com/fr/montagne/hiver/neige-meteo-et-webcams"
	},
	{
		"id": "montbelu",
		"name": "Mont Bélu",
		"prov": "QC",
		"town": "Saguenay",
		"region": "east",
		"lat": 48.3212,
		"lon": -70.83356,
		"baseLat": 48.32304,
		"baseLon": -70.83954,
		"top": 193,
		"base": 22,
		"runs": 14,
		"levels": {
			"easy": 2,
			"intermediate": 2,
			"advanced": 9,
			"unrated": 1
		},
		"mix": {
			"easy": .27,
			"intermediate": .2,
			"advanced": .49,
			"unrated": .04
		},
		"lifts": {
			"chair": 1,
			"surface": 1
		},
		"longestRun": 1212,
		"litRuns": 1,
		"site": "https://www.montbelu.com/",
		"statusFeed": "none",
		"season": {
			"open": "11-25",
			"close": "04-12"
		},
		"price": {
			"currency": "CAD",
			"adult": 33.05,
			"season": "2026-27",
			"sources": ["https://www.montbelu.com/horaire-tarifs"],
			"checked": "2026-12-28",
			"child": 25.01
		},
		"passes": [],
		"lidar": 1,
		"part": 29
	},
	{
		"id": "montlacvert",
		"name": "Mont Lac-Vert",
		"prov": "QC",
		"town": "Hébertville",
		"region": "east",
		"lat": 48.3514,
		"lon": -71.60817,
		"baseLat": 48.35555,
		"baseLon": -71.60672,
		"top": 397,
		"base": 174,
		"runs": 10,
		"levels": {
			"easy": 2,
			"intermediate": 2,
			"advanced": 5,
			"expert": 1
		},
		"mix": {
			"easy": .26,
			"intermediate": .23,
			"advanced": .47,
			"expert": .05
		},
		"lifts": { "chair": 2 },
		"longestRun": 1441,
		"litRuns": 0,
		"site": "https://www.montlacvert.com/",
		"statusFeed": "none",
		"season": {
			"open": "12-21",
			"close": "04-12",
			"set": true
		},
		"price": {
			"currency": "CAD",
			"adult": 65,
			"season": "2026-27",
			"sources": ["https://www.montlacvert.com/fr/horaire-tarifs-billets-hiver-2026-2027"],
			"checked": "2026-12-28",
			"child": 42
		},
		"passes": [],
		"lidar": 1,
		"part": 29
	},
	{
		"id": "levalinouet",
		"name": "Le Valinouet",
		"prov": "QC",
		"town": "Saint-David-de-Falardeau",
		"region": "east",
		"lat": 48.64878,
		"lon": -70.89585,
		"baseLat": 48.65549,
		"baseLon": -70.89333,
		"top": 792,
		"base": 441,
		"runs": 22,
		"levels": {
			"easy": 11,
			"intermediate": 9,
			"advanced": 2
		},
		"mix": {
			"easy": .5,
			"intermediate": .41,
			"advanced": .09
		},
		"lifts": {
			"chair": 3,
			"surface": 1,
			"carpet": 1
		},
		"longestRun": 1874,
		"litRuns": 0,
		"site": "https://valinouet.qc.ca/",
		"statusFeed": "none",
		"season": {
			"open": "11-25",
			"close": "04-12",
			"shut": "2026-12-28"
		},
		"price": {
			"currency": "CAD",
			"adult": 77,
			"season": "2026-27",
			"sources": ["https://valinouet.qc.ca/tarifs/"],
			"checked": "2026-12-28",
			"child": 46
		},
		"passes": [],
		"lidar": 1,
		"part": 29
	},
	{
		"id": "touristiquemassifsud",
		"name": "Massif du Sud",
		"prov": "QC",
		"town": "Notre-Dame-Auxiliatrice-de-Buckland",
		"region": "east",
		"lat": 46.61343,
		"lon": -70.48586,
		"baseLat": 46.62071,
		"baseLon": -70.49056,
		"top": 899,
		"base": 521,
		"runs": 28,
		"levels": {
			"easy": 6,
			"intermediate": 3,
			"advanced": 10,
			"expert": 9
		},
		"mix": {
			"easy": .28,
			"intermediate": .11,
			"advanced": .32,
			"expert": .29
		},
		"lifts": {
			"chair": 1,
			"surface": 1
		},
		"longestRun": 3116,
		"litRuns": 0,
		"site": "https://massifdusud.net",
		"statusFeed": "none",
		"season": {
			"open": "01-02",
			"close": "04-12",
			"set": true
		},
		"price": {
			"currency": "CAD",
			"adult": 99,
			"season": "2026-27",
			"sources": ["https://massifdusud.net/en/tarifs"],
			"checked": "2026-12-28",
			"weekday": 84.5
		},
		"passes": ["Indy"],
		"lidar": 1,
		"part": 30,
		"cams": "https://massifdusud.net/fr/webcams"
	},
	{
		"id": "sugarloaf",
		"name": "Sugarloaf",
		"prov": "ME",
		"town": null,
		"region": "east",
		"lat": 45.04904,
		"lon": -70.31583,
		"baseLat": 45.05342,
		"baseLon": -70.3062,
		"top": 1269,
		"base": 426,
		"runs": 134,
		"levels": {
			"easy": 46,
			"intermediate": 42,
			"advanced": 28,
			"expert": 18
		},
		"mix": {
			"easy": .43,
			"intermediate": .3,
			"advanced": .18,
			"expert": .09
		},
		"lifts": {
			"chair": 13,
			"surface": 1,
			"carpet": 1
		},
		"longestRun": 1492,
		"litRuns": 0,
		"site": "https://www.sugarloaf.com/",
		"statusFeed": "none",
		"season": {
			"open": "12-01",
			"close": "04-01"
		},
		"price": {
			"currency": "USD",
			"season": "unknown",
			"sources": [],
			"checked": "2026-12-28"
		},
		"passes": ["Ikon", "Mountain Collective"],
		"part": 30
	},
	{
		"id": "montedouard",
		"name": "Mont Édouard",
		"prov": "QC",
		"town": "L'Anse-Saint-Jean",
		"region": "east",
		"lat": 48.15975,
		"lon": -70.28848,
		"baseLat": 48.16687,
		"baseLon": -70.28779,
		"top": 629,
		"base": 182,
		"runs": 29,
		"levels": {
			"easy": 3,
			"intermediate": 7,
			"advanced": 12,
			"expert": 5,
			"unrated": 2
		},
		"mix": {
			"easy": .18,
			"intermediate": .36,
			"advanced": .29,
			"expert": .12,
			"unrated": .04
		},
		"lifts": { "chair": 2 },
		"longestRun": 2988,
		"litRuns": 0,
		"site": "https://www.montedouard.com/",
		"statusFeed": "none",
		"season": {
			"open": "12-12",
			"close": "04-12",
			"set": true
		},
		"price": {
			"currency": "CAD",
			"season": "unknown",
			"sources": [],
			"checked": "2026-12-28"
		},
		"passes": ["Indy"],
		"lidar": 1,
		"part": 30,
		"cams": "https://www.montedouard.com/en/cameradirect-1"
	},
	{
		"id": "montgrandfonds",
		"name": "Mont Grand-Fonds",
		"prov": "QC",
		"town": "La Malbaie",
		"region": "east",
		"lat": 47.76925,
		"lon": -70.0932,
		"baseLat": 47.77144,
		"baseLon": -70.10162,
		"top": 726,
		"base": 395,
		"runs": 14,
		"levels": {
			"easy": 4,
			"intermediate": 5,
			"advanced": 3,
			"expert": 2
		},
		"mix": {
			"easy": .35,
			"intermediate": .32,
			"advanced": .21,
			"expert": .12
		},
		"lifts": {
			"chair": 1,
			"surface": 2
		},
		"longestRun": 2246,
		"litRuns": 0,
		"site": "https://montgrandfonds.com",
		"statusFeed": "none",
		"season": {
			"open": "12-12",
			"close": "04-12",
			"set": true
		},
		"price": {
			"currency": "CAD",
			"season": "unknown",
			"sources": [],
			"checked": "2026-12-28"
		},
		"passes": [],
		"lidar": 1,
		"part": 30,
		"cams": "https://montgrandfonds.com/fr/webcam"
	},
	{
		"id": "bigmoose",
		"name": "Big Moose Mountain",
		"prov": "ME",
		"town": "Northwest Piscataquis",
		"region": "east",
		"lat": 45.49764,
		"lon": -69.70563,
		"baseLat": 45.50647,
		"baseLon": -69.70089,
		"top": 580,
		"base": 404,
		"runs": 23,
		"levels": {
			"easy": 1,
			"intermediate": 16,
			"advanced": 5,
			"expert": 1
		},
		"mix": {
			"easy": .05,
			"intermediate": .57,
			"advanced": .3,
			"expert": .04,
			"unrated": .04
		},
		"lifts": {
			"chair": 1,
			"surface": 1
		},
		"longestRun": 1553,
		"litRuns": 0,
		"site": "https://skibigmoose.com/",
		"statusFeed": "none",
		"season": {
			"open": "12-01",
			"close": "04-01"
		},
		"price": {
			"currency": "USD",
			"season": "unknown",
			"sources": [],
			"checked": "2026-12-28"
		},
		"passes": ["Indy"],
		"part": 30,
		"cams": "https://skibigmoose.com/live-web-cam"
	},
	{
		"id": "camdenbowl",
		"name": "Camden Snow Bowl",
		"prov": "ME",
		"town": "Camden",
		"region": "east",
		"lat": 44.21427,
		"lon": -69.14107,
		"baseLat": 44.2157,
		"baseLon": -69.13414,
		"top": 326,
		"base": 73,
		"runs": 28,
		"levels": {
			"easy": 4,
			"intermediate": 14,
			"advanced": 9,
			"expert": 1
		},
		"mix": {
			"easy": .2,
			"intermediate": .63,
			"advanced": .16
		},
		"lifts": {
			"chair": 2,
			"carpet": 1
		},
		"longestRun": 1510,
		"litRuns": 0,
		"site": "https://www.camdensnowbowl.com/",
		"statusFeed": "none",
		"season": {
			"open": "01-09",
			"close": "04-01",
			"set": true
		},
		"price": {
			"currency": "USD",
			"adult": 65,
			"season": "unknown",
			"sources": ["https://camdensnowbowl.com/lift-ticket/"],
			"checked": "2026-12-28",
			"weekday": 55
		},
		"passes": ["Indy"],
		"part": 30,
		"cams": "https://camdensnowbowl.com/web-cam/"
	},
	{
		"id": "montfarlagne",
		"name": "Mont Farlagne",
		"prov": "NB",
		"town": "Edmundston",
		"region": "atlantic",
		"lat": 47.41068,
		"lon": -68.38511,
		"baseLat": 47.4135,
		"baseLon": -68.38138,
		"top": 329,
		"base": 151,
		"runs": 15,
		"levels": {
			"easy": 3,
			"intermediate": 6,
			"advanced": 6
		},
		"mix": {
			"easy": .16,
			"intermediate": .37,
			"advanced": .3,
			"unrated": .17
		},
		"lifts": {
			"chair": 1,
			"surface": 2
		},
		"longestRun": 817,
		"litRuns": 0,
		"site": "https://montfarlagne.com",
		"statusFeed": "none",
		"season": {
			"open": "12-20",
			"close": "03-31"
		},
		"price": {
			"currency": "CAD",
			"season": "unknown",
			"sources": [],
			"checked": "2026-12-28"
		},
		"passes": [],
		"lidar": 1,
		"part": 30
	},
	{
		"id": "parcmontcomi",
		"name": "Parc du Mont-Comi",
		"prov": "QC",
		"town": "Saint-Donat",
		"region": "east",
		"lat": 48.46763,
		"lon": -68.19975,
		"baseLat": 48.46933,
		"baseLon": -68.19619,
		"top": 569,
		"base": 282,
		"runs": 11,
		"levels": {
			"easy": 5,
			"intermediate": 5,
			"advanced": 1
		},
		"mix": {
			"easy": .6,
			"intermediate": .36,
			"advanced": .05
		},
		"lifts": {
			"chair": 2,
			"surface": 2
		},
		"longestRun": 1510,
		"litRuns": 0,
		"site": "https://mont-comi.ca/",
		"statusFeed": "none",
		"season": {
			"open": "11-25",
			"close": "04-12"
		},
		"price": {
			"currency": "CAD",
			"season": "unknown",
			"sources": [],
			"checked": "2026-12-28"
		},
		"passes": [],
		"lidar": 1,
		"part": 30,
		"cams": "https://www.ipcamlive.com/5a348b49b950e"
	},
	{
		"id": "monttibasse",
		"name": "Mont Ti-Basse",
		"prov": "QC",
		"town": "Baie-Comeau",
		"region": "east",
		"lat": 49.2893,
		"lon": -68.17156,
		"baseLat": 49.2891,
		"baseLon": -68.16795,
		"top": 180,
		"base": 63,
		"runs": 17,
		"levels": {
			"easy": 6,
			"intermediate": 6,
			"advanced": 5
		},
		"mix": {
			"easy": .48,
			"intermediate": .28,
			"advanced": .23
		},
		"lifts": {
			"chair": 2,
			"surface": 2
		},
		"longestRun": 1005,
		"litRuns": 9,
		"site": "https://www.monttibasse.com/",
		"statusFeed": "none",
		"season": {
			"open": "11-25",
			"close": "04-12"
		},
		"price": {
			"currency": "CAD",
			"season": "unknown",
			"sources": [],
			"checked": "2026-12-28"
		},
		"passes": [],
		"lidar": 1,
		"part": 30
	},
	{
		"id": "bigrock",
		"name": "Big Rock Mountain",
		"prov": "ME",
		"town": "Mars Hill",
		"region": "east",
		"lat": 46.52386,
		"lon": -67.82231,
		"baseLat": 46.52168,
		"baseLon": -67.82833,
		"top": 487,
		"base": 201,
		"runs": 33,
		"levels": {
			"easy": 5,
			"intermediate": 23,
			"advanced": 5
		},
		"mix": {
			"easy": .08,
			"intermediate": .66,
			"advanced": .26
		},
		"lifts": {
			"chair": 3,
			"carpet": 1
		},
		"longestRun": 767,
		"litRuns": 0,
		"site": "https://www.bigrockmaine.com",
		"statusFeed": "none",
		"season": {
			"open": "12-01",
			"close": "04-01"
		},
		"price": {
			"currency": "USD",
			"season": "unknown",
			"sources": [],
			"checked": "2026-12-28"
		},
		"passes": ["Indy"],
		"part": 30
	},
	{
		"id": "valdirene",
		"name": "Val-d'Irène",
		"prov": "QC",
		"town": "Sainte-Irène",
		"region": "east",
		"lat": 48.47768,
		"lon": -67.57955,
		"baseLat": 48.47283,
		"baseLon": -67.57301,
		"top": 688,
		"base": 444,
		"runs": 22,
		"levels": {
			"easy": 2,
			"intermediate": 9,
			"advanced": 6,
			"expert": 5
		},
		"mix": {
			"easy": .25,
			"intermediate": .41,
			"advanced": .17,
			"expert": .16
		},
		"lifts": {
			"chair": 1,
			"surface": 1
		},
		"longestRun": 1999,
		"litRuns": 0,
		"site": "https://valdi.ski/en/home.html",
		"statusFeed": "none",
		"season": {
			"open": "12-27",
			"close": "04-12",
			"set": true
		},
		"price": {
			"currency": "CAD",
			"adult": 53.55,
			"season": "2026-27",
			"sources": ["https://valdi.ski/en/rates-and-schedule/rates.html"],
			"checked": "2026-12-28",
			"child": 32.2
		},
		"passes": ["Indy"],
		"lidar": 1,
		"part": 30,
		"cams": "https://www.skaping.com/tourisme-gaspesie/parc-regional-val-irene"
	},
	{
		"id": "crabbe",
		"name": "Crabbe Mountain",
		"prov": "NB",
		"town": "Lower Hainesville",
		"region": "atlantic",
		"lat": 46.12364,
		"lon": -67.10764,
		"baseLat": 46.11886,
		"baseLon": -67.10141,
		"top": 390,
		"base": 151,
		"runs": 33,
		"levels": {
			"easy": 4,
			"intermediate": 10,
			"advanced": 18,
			"expert": 1
		},
		"mix": {
			"easy": .24,
			"intermediate": .33,
			"advanced": .4,
			"expert": .03
		},
		"lifts": {
			"chair": 1,
			"surface": 2
		},
		"longestRun": 2099,
		"litRuns": 6,
		"site": "https://www.crabbemountain.com/",
		"statusFeed": "runs",
		"season": {
			"open": "12-20",
			"close": "03-31"
		},
		"price": {
			"currency": "CAD",
			"adult": 59,
			"season": "unknown",
			"sources": ["https://www.crabbemountain.com/lift-tickets/"],
			"checked": "2026-12-28",
			"rentalSki": 44,
			"rentalBoard": 44,
			"lesson": 95
		},
		"passes": [],
		"lidar": 1,
		"part": 30,
		"cams": "https://www.crabbemountain.com/webcam/"
	},
	{
		"id": "smokey",
		"name": "Smokey Mountain",
		"prov": "NL",
		"town": null,
		"region": "atlantic",
		"lat": 52.97718,
		"lon": -66.92859,
		"baseLat": 52.97933,
		"baseLon": -66.9211,
		"top": 800,
		"base": 598,
		"runs": 25,
		"levels": {
			"easy": 9,
			"intermediate": 7,
			"advanced": 9
		},
		"mix": {
			"easy": .34,
			"intermediate": .4,
			"advanced": .26
		},
		"lifts": {
			"chair": 3,
			"carpet": 1
		},
		"longestRun": 724,
		"litRuns": 0,
		"site": "http://www.skismokey.ca/",
		"statusFeed": "none",
		"season": {
			"open": "12-20",
			"close": "03-31"
		},
		"price": {
			"currency": "CAD",
			"season": "unknown",
			"sources": [],
			"checked": "2026-12-28"
		},
		"passes": ["Indy"],
		"lidar": 0,
		"part": 31
	},
	{
		"id": "gallix",
		"name": "Gallix",
		"prov": "QC",
		"town": "Port-Cartier",
		"region": "east",
		"lat": 50.17449,
		"lon": -66.71442,
		"baseLat": 50.17654,
		"baseLon": -66.70976,
		"top": 232,
		"base": 68,
		"runs": 18,
		"levels": {
			"easy": 3,
			"intermediate": 7,
			"advanced": 6,
			"expert": 1,
			"unrated": 1
		},
		"mix": {
			"easy": .29,
			"intermediate": .31,
			"advanced": .31,
			"expert": .03,
			"unrated": .05
		},
		"lifts": {
			"chair": 1,
			"surface": 2
		},
		"longestRun": 830,
		"litRuns": 0,
		"site": "https://www.skigallix.com/",
		"statusFeed": "none",
		"season": {
			"open": "12-21",
			"close": "04-12",
			"set": true
		},
		"price": {
			"currency": "CAD",
			"season": "unknown",
			"sources": [],
			"checked": "2026-12-28"
		},
		"passes": [],
		"lidar": 1,
		"part": 31
	},
	{
		"id": "sugarloafprovincialpar",
		"name": "Sugarloaf Provincial Park",
		"prov": "NB",
		"town": "Atholville",
		"region": "atlantic",
		"lat": 47.97945,
		"lon": -66.69165,
		"baseLat": 47.98212,
		"baseLon": -66.69399,
		"top": 199,
		"base": 43,
		"runs": 15,
		"levels": {
			"easy": 3,
			"intermediate": 4,
			"advanced": 5,
			"park": 1,
			"unrated": 2
		},
		"mix": {
			"easy": .22,
			"intermediate": .27,
			"advanced": .3,
			"park": .06,
			"unrated": .15
		},
		"lifts": {
			"chair": 1,
			"surface": 1,
			"carpet": 1
		},
		"longestRun": 1735,
		"litRuns": 4,
		"site": "https://parcsugarloafpark.ca/",
		"statusFeed": "none",
		"season": {
			"open": "12-20",
			"close": "03-31"
		},
		"price": {
			"currency": "CAD",
			"season": "unknown",
			"sources": [],
			"checked": "2026-12-28"
		},
		"passes": [],
		"lidar": 1,
		"part": 31
	},
	{
		"id": "pinrouge",
		"name": "Pin Rouge",
		"prov": "QC",
		"town": null,
		"region": "east",
		"lat": 48.31752,
		"lon": -65.71953,
		"baseLat": 48.31438,
		"baseLon": -65.7304,
		"top": 498,
		"base": 52,
		"runs": 26,
		"levels": {
			"easy": 1,
			"intermediate": 11,
			"advanced": 9,
			"expert": 4,
			"unrated": 1
		},
		"mix": {
			"easy": .17,
			"intermediate": .47,
			"advanced": .22,
			"expert": .11,
			"unrated": .03
		},
		"lifts": {
			"chair": 1,
			"surface": 1
		},
		"longestRun": 3021,
		"litRuns": 0,
		"site": "https://www.pinrouge.com/",
		"statusFeed": "none",
		"season": {
			"open": "12-19",
			"close": "04-12",
			"set": true
		},
		"price": {
			"currency": "CAD",
			"season": "unknown",
			"sources": [],
			"checked": "2026-12-28"
		},
		"passes": [],
		"lidar": 1,
		"part": 31
	},
	{
		"id": "poley",
		"name": "Poley Mountain",
		"prov": "NB",
		"town": "Sussex",
		"region": "atlantic",
		"lat": 45.6775,
		"lon": -65.37822,
		"baseLat": 45.68191,
		"baseLon": -65.38122,
		"top": 283,
		"base": 86,
		"runs": 13,
		"levels": {
			"easy": 5,
			"intermediate": 4,
			"advanced": 4
		},
		"mix": {
			"easy": .58,
			"intermediate": .16,
			"advanced": .23,
			"expert": .02,
			"unrated": .01
		},
		"lifts": {
			"chair": 2,
			"surface": 2,
			"carpet": 1
		},
		"longestRun": 1658,
		"litRuns": 1,
		"site": "https://www.poleymountain.com",
		"statusFeed": "none",
		"season": {
			"open": "12-20",
			"close": "03-31",
			"shut": "2026-12-28"
		},
		"price": {
			"currency": "CAD",
			"adult": 60,
			"season": "unknown",
			"sources": ["https://www.poleymountain.com/lift-tickets"],
			"checked": "2026-12-28",
			"lesson": 90
		},
		"passes": [],
		"lidar": 1,
		"part": 31,
		"cams": "https://www.poleymountain.com/mountain/conditions/#webcams"
	},
	{
		"id": "montbechervaise",
		"name": "Mont Béchervaise",
		"prov": "QC",
		"town": "Gaspé",
		"region": "east",
		"lat": 48.84196,
		"lon": -64.54259,
		"baseLat": 48.83677,
		"baseLon": -64.54204,
		"top": 343,
		"base": 98,
		"runs": 27,
		"levels": {
			"easy": 7,
			"intermediate": 4,
			"advanced": 4,
			"expert": 10,
			"unrated": 2
		},
		"mix": {
			"easy": .19,
			"intermediate": .27,
			"advanced": .12,
			"expert": .33,
			"unrated": .09
		},
		"lifts": {
			"chair": 1,
			"carpet": 1
		},
		"longestRun": 1227,
		"litRuns": 0,
		"site": "https://www.montbechervaise.ca/",
		"statusFeed": "none",
		"season": {
			"open": "11-25",
			"close": "04-12"
		},
		"price": {
			"currency": "CAD",
			"season": "unknown",
			"sources": [],
			"checked": "2026-12-28"
		},
		"passes": [],
		"lidar": 1,
		"part": 31
	},
	{
		"id": "martock",
		"name": "Ski Martock",
		"prov": "NS",
		"town": "Windsor",
		"region": "atlantic",
		"lat": 44.93294,
		"lon": -64.16708,
		"baseLat": 44.93576,
		"baseLon": -64.1704,
		"top": 189,
		"base": 25,
		"runs": 11,
		"levels": {
			"easy": 4,
			"intermediate": 7
		},
		"mix": {
			"easy": .15,
			"intermediate": .85
		},
		"lifts": {
			"chair": 1,
			"surface": 1,
			"carpet": 1
		},
		"longestRun": 866,
		"litRuns": 5,
		"site": "https://www.martock.com/",
		"statusFeed": "none",
		"season": {
			"open": "12-20",
			"close": "03-31"
		},
		"price": {
			"currency": "CAD",
			"adult": 65,
			"season": "2026-27",
			"sources": ["https://www.martock.com/rates/"],
			"checked": "2026-12-27",
			"child": 53,
			"rentalSki": 50,
			"seasonPass": 399.95
		},
		"passes": [],
		"lidar": 1,
		"part": 31,
		"cams": "https://www.martock.com/mountain/webcam/"
	},
	{
		"id": "wentworth",
		"name": "Ski Wentworth",
		"prov": "NS",
		"town": "Wentworth",
		"region": "atlantic",
		"lat": 45.60756,
		"lon": -63.55114,
		"baseLat": 45.61048,
		"baseLon": -63.56106,
		"top": 283,
		"base": 54,
		"runs": 27,
		"levels": {
			"easy": 8,
			"intermediate": 11,
			"advanced": 6,
			"expert": 1,
			"park": 1
		},
		"mix": {
			"easy": .46,
			"intermediate": .33,
			"advanced": .17,
			"expert": .03,
			"park": .01
		},
		"lifts": {
			"chair": 2,
			"surface": 1
		},
		"longestRun": 2003,
		"litRuns": 5,
		"site": "https://skiwentworth.ca/",
		"statusFeed": "none",
		"season": {
			"open": "12-20",
			"close": "03-31"
		},
		"price": {
			"currency": "CAD",
			"adult": 72,
			"season": "2026-27",
			"sources": ["https://www.skiwentworth.ca/lift-tickets"],
			"checked": "2026-12-28",
			"weekday": 55,
			"child": 45,
			"lesson": 120
		},
		"passes": [],
		"lidar": 1,
		"part": 31,
		"cams": "https://www.novascotiawebcams.com/webcams/ski-wentworth"
	},
	{
		"id": "beneoin",
		"name": "Ben Eoin",
		"prov": "NS",
		"town": null,
		"region": "atlantic",
		"lat": 45.97168,
		"lon": -60.43333,
		"baseLat": 45.97449,
		"baseLon": -60.43532,
		"top": 155,
		"base": 10,
		"runs": 11,
		"levels": {
			"easy": 2,
			"intermediate": 5,
			"advanced": 3,
			"expert": 1
		},
		"mix": {
			"easy": .21,
			"intermediate": .4,
			"advanced": .22,
			"expert": .12,
			"unrated": .06
		},
		"lifts": {
			"chair": 1,
			"carpet": 1
		},
		"longestRun": 1127,
		"litRuns": 11,
		"site": "https://www.skibeneoin.com/",
		"statusFeed": "none",
		"season": {
			"open": "12-20",
			"close": "03-31"
		},
		"price": {
			"currency": "CAD",
			"season": "unknown",
			"sources": [],
			"checked": "2026-12-28"
		},
		"passes": [],
		"lidar": 1,
		"part": 31
	},
	{
		"id": "capesmokey",
		"name": "Cape Smokey",
		"prov": "NS",
		"town": null,
		"region": "atlantic",
		"lat": 46.62286,
		"lon": -60.42676,
		"baseLat": 46.62749,
		"baseLon": -60.42134,
		"top": 285,
		"base": 16,
		"runs": 16,
		"levels": {
			"easy": 2,
			"intermediate": 7,
			"advanced": 3,
			"expert": 2,
			"unrated": 2
		},
		"mix": {
			"easy": .21,
			"intermediate": .53,
			"advanced": .15,
			"expert": .04,
			"unrated": .07
		},
		"lifts": {
			"gondola": 1,
			"surface": 1
		},
		"longestRun": 1194,
		"litRuns": 0,
		"site": "https://capesmokey.ca/",
		"statusFeed": "none",
		"season": {
			"open": "12-26",
			"close": "03-31",
			"set": true
		},
		"price": {
			"currency": "CAD",
			"season": "unknown",
			"sources": [],
			"checked": "2026-12-28"
		},
		"passes": [],
		"lidar": 1,
		"part": 31,
		"cams": "https://www.capesmokey.ca/conditions/#webcams"
	},
	{
		"id": "marble",
		"name": "Marble Mountain",
		"prov": "NL",
		"town": "Steady Brook",
		"region": "atlantic",
		"lat": 48.94069,
		"lon": -57.82367,
		"baseLat": 48.94785,
		"baseLon": -57.83252,
		"top": 470,
		"base": 20,
		"runs": 42,
		"levels": {
			"easy": 5,
			"intermediate": 18,
			"advanced": 12,
			"expert": 7
		},
		"mix": {
			"easy": .21,
			"intermediate": .38,
			"advanced": .28,
			"expert": .12,
			"unrated": .01
		},
		"lifts": {
			"chair": 1,
			"carpet": 2
		},
		"longestRun": 2932,
		"litRuns": 11,
		"site": "https://www.skimarble.com/",
		"statusFeed": "none",
		"season": {
			"open": "12-20",
			"close": "03-31"
		},
		"price": {
			"currency": "CAD",
			"adult": 59,
			"season": "unknown",
			"sources": ["https://skimarble.com/day-lift-tickets/"],
			"checked": "2026-12-28"
		},
		"passes": ["Indy"],
		"lidar": .23,
		"part": 31,
		"cams": "https://skimarble.com/live-web-cam/"
	},
	{
		"id": "whitehills",
		"name": "White Hills",
		"prov": "NL",
		"town": null,
		"region": "atlantic",
		"lat": 48.16108,
		"lon": -54.05233,
		"baseLat": 48.16338,
		"baseLon": -54.04682,
		"top": 367,
		"base": 211,
		"runs": 20,
		"levels": {
			"easy": 4,
			"intermediate": 7,
			"advanced": 8,
			"unrated": 1
		},
		"mix": {
			"easy": .26,
			"intermediate": .47,
			"advanced": .26,
			"unrated": .01
		},
		"lifts": {
			"chair": 1,
			"carpet": 1
		},
		"longestRun": 1341,
		"litRuns": 0,
		"site": "https://www.whitehillsresort.com/",
		"statusFeed": "none",
		"season": {
			"open": "12-20",
			"close": "03-31"
		},
		"price": {
			"currency": "CAD",
			"adult": 59,
			"season": "unknown",
			"sources": ["https://www.whitehillsresort.com/tickets"],
			"checked": "2026-12-28",
			"child": 45
		},
		"passes": [],
		"lidar": 1,
		"part": 31
	},
	{
		"id": "valley",
		"name": "Snow Valley",
		"prov": "CA",
		"town": null,
		"region": "sierra",
		"lat": 34.21296,
		"lon": -117.03673,
		"baseLat": 34.22287,
		"baseLon": -117.03823,
		"top": 2387,
		"base": 2050,
		"runs": 29,
		"levels": {
			"easy": 4,
			"intermediate": 14,
			"advanced": 8,
			"expert": 3
		},
		"mix": {
			"easy": .21,
			"intermediate": .55,
			"advanced": .17,
			"expert": .05,
			"unrated": .02
		},
		"lifts": { "chair": 12 },
		"longestRun": 1319,
		"litRuns": 1,
		"site": "https://www.bigbearmountainresort.com/",
		"statusFeed": "none",
		"season": {
			"open": "11-27",
			"close": "04-15",
			"set": true
		},
		"price": {
			"currency": "USD",
			"adult": 109,
			"season": "2026-27",
			"sources": ["https://www.bigbearmountainresort.com/ski-and-snowboard/lift-tickets"],
			"checked": "2026-12-28",
			"child": 69
		},
		"passes": ["Ikon"],
		"part": 32,
		"cams": "https://www.bigbearmountainresort.com/webcams"
	},
	{
		"id": "bear",
		"name": "Bear Mountain",
		"prov": "CA",
		"town": "Big Bear Lake",
		"region": "sierra",
		"lat": 34.21949,
		"lon": -116.85937,
		"baseLat": 34.22875,
		"baseLon": -116.85874,
		"top": 2678,
		"base": 2177,
		"runs": 25,
		"levels": {
			"easy": 7,
			"intermediate": 11,
			"advanced": 4,
			"expert": 3
		},
		"mix": {
			"easy": .3,
			"intermediate": .43,
			"advanced": .13,
			"expert": .14
		},
		"lifts": {
			"chair": 7,
			"carpet": 4
		},
		"longestRun": 1569,
		"litRuns": 0,
		"site": "https://www.bigbearmountainresort.com/",
		"statusFeed": "runs",
		"season": {
			"open": "11-25",
			"close": "04-15",
			"set": true
		},
		"price": {
			"currency": "USD",
			"adult": 179,
			"season": "2026-27",
			"sources": ["https://www.bigbearmountainresort.com/ski-and-snowboard/lift-tickets"],
			"checked": "2026-12-28",
			"child": 90
		},
		"passes": ["Ikon"],
		"part": 32,
		"cams": "https://www.bigbearmountainresort.com/webcams"
	},
	{
		"id": "summit",
		"name": "Snow Summit",
		"prov": "CA",
		"town": "Big Bear Lake",
		"region": "sierra",
		"lat": 34.2286,
		"lon": -116.89166,
		"baseLat": 34.23667,
		"baseLon": -116.88805,
		"top": 2493,
		"base": 2125,
		"runs": 32,
		"levels": {
			"easy": 9,
			"intermediate": 14,
			"advanced": 6,
			"expert": 3
		},
		"mix": {
			"easy": .33,
			"intermediate": .5,
			"advanced": .11,
			"expert": .06
		},
		"lifts": {
			"chair": 10,
			"carpet": 5
		},
		"longestRun": 1903,
		"litRuns": 9,
		"site": "https://www.bigbearmountainresort.com/",
		"statusFeed": "runs",
		"season": {
			"open": "11-25",
			"close": "04-15",
			"set": true
		},
		"price": {
			"currency": "USD",
			"adult": 179,
			"season": "2026-27",
			"sources": ["https://www.bigbearmountainresort.com/ski-and-snowboard/lift-tickets"],
			"checked": "2026-12-28",
			"child": 90
		},
		"passes": ["Ikon"],
		"part": 32,
		"cams": "https://www.bigbearmountainresort.com/webcams"
	},
	{
		"id": "baldy",
		"name": "Mt. Baldy",
		"prov": "CA",
		"town": null,
		"region": "sierra",
		"lat": 34.2736,
		"lon": -117.61199,
		"baseLat": 34.27009,
		"baseLon": -117.62177,
		"top": 2608,
		"base": 1974,
		"runs": 27,
		"levels": {
			"easy": 4,
			"intermediate": 8,
			"advanced": 9,
			"expert": 6
		},
		"mix": {
			"easy": .18,
			"intermediate": .37,
			"advanced": .23,
			"expert": .21
		},
		"lifts": { "chair": 4 },
		"longestRun": 1338,
		"litRuns": 0,
		"site": "https://mtbaldyresort.com/",
		"statusFeed": "none",
		"season": {
			"open": "12-01",
			"close": "04-15",
			"days": [
				0,
				5,
				6
			]
		},
		"price": {
			"currency": "USD",
			"season": "unknown",
			"sources": [],
			"checked": "2026-12-28"
		},
		"passes": [],
		"part": 32,
		"cams": "https://mtbaldyresort.com/web-cam"
	},
	{
		"id": "high",
		"name": "Mountain High",
		"prov": "CA",
		"town": null,
		"region": "sierra",
		"lat": 34.37205,
		"lon": -117.68633,
		"baseLat": 34.37655,
		"baseLon": -117.69199,
		"top": 2494,
		"base": 2008,
		"runs": 37,
		"levels": {
			"easy": 8,
			"intermediate": 11,
			"advanced": 16,
			"expert": 2
		},
		"mix": {
			"easy": .21,
			"intermediate": .43,
			"advanced": .32,
			"expert": .04
		},
		"lifts": {
			"chair": 8,
			"carpet": 4
		},
		"longestRun": 1899,
		"litRuns": 0,
		"site": "https://www.mthigh.com/",
		"statusFeed": "none",
		"season": {
			"open": "12-01",
			"close": "04-15"
		},
		"price": {
			"currency": "USD",
			"adult": 169,
			"season": "unknown",
			"sources": ["https://shop.mthigh.com/"],
			"checked": "2026-12-28"
		},
		"passes": ["Indy"],
		"part": 32
	},
	{
		"id": "altasierra",
		"name": "Alta Sierra",
		"prov": "CA",
		"town": null,
		"region": "sierra",
		"lat": 35.70981,
		"lon": -118.55926,
		"baseLat": 35.71002,
		"baseLon": -118.55779,
		"top": 2153,
		"base": 2036,
		"runs": 7,
		"levels": {
			"easy": 2,
			"intermediate": 3,
			"advanced": 2
		},
		"mix": {
			"easy": .33,
			"intermediate": .43,
			"advanced": .24
		},
		"lifts": {
			"chair": 2,
			"surface": 1
		},
		"longestRun": 435,
		"litRuns": 0,
		"site": "https://altasierraski.com/",
		"statusFeed": "none",
		"season": {
			"open": "12-01",
			"close": "04-15",
			"shut": "2026-12-28"
		},
		"price": {
			"currency": "USD",
			"adult": 80,
			"season": "2026-27",
			"sources": ["https://altasierraski.com/v2/tickets.aspx"],
			"checked": "2026-12-28",
			"child": 70
		},
		"passes": [],
		"part": 32,
		"cams": "https://altasierraski.com/v2/Webcams.aspx"
	},
	{
		"id": "leecanyon",
		"name": "Lee Canyon",
		"prov": "NV",
		"town": null,
		"region": "sierra",
		"lat": 36.30063,
		"lon": -115.68007,
		"baseLat": 36.30465,
		"baseLon": -115.67723,
		"top": 2850,
		"base": 2617,
		"runs": 30,
		"levels": {
			"easy": 5,
			"intermediate": 11,
			"advanced": 14
		},
		"mix": {
			"easy": .17,
			"intermediate": .42,
			"advanced": .42
		},
		"lifts": {
			"chair": 4,
			"carpet": 2
		},
		"longestRun": 916,
		"litRuns": 0,
		"site": "https://www.leecanyonlv.com/",
		"statusFeed": "none",
		"season": {
			"open": "11-20",
			"close": "03-21"
		},
		"price": {
			"currency": "USD",
			"season": "unknown",
			"sources": [],
			"checked": "2026-12-28"
		},
		"passes": [],
		"part": 32,
		"cams": "https://www.leecanyonlv.com/webcams/"
	},
	{
		"id": "chinapeak",
		"name": "China Peak",
		"prov": "CA",
		"town": null,
		"region": "sierra",
		"lat": 37.22663,
		"lon": -119.15724,
		"baseLat": 37.23582,
		"baseLon": -119.15593,
		"top": 2629,
		"base": 2143,
		"runs": 54,
		"levels": {
			"easy": 7,
			"intermediate": 29,
			"advanced": 14,
			"expert": 4
		},
		"mix": {
			"easy": .2,
			"intermediate": .51,
			"advanced": .2,
			"expert": .09,
			"unrated": .01
		},
		"lifts": {
			"chair": 6,
			"surface": 1,
			"carpet": 3
		},
		"longestRun": 3591,
		"litRuns": 0,
		"site": "https://www.skichinapeak.com/",
		"statusFeed": "none",
		"season": {
			"open": "11-21",
			"close": "04-15",
			"set": true
		},
		"price": {
			"currency": "USD",
			"season": "unknown",
			"sources": [],
			"checked": "2026-12-28"
		},
		"passes": ["Indy"],
		"part": 32,
		"cams": "https://www.skichinapeak.com/webcams"
	},
	{
		"id": "mammoth",
		"name": "Mammoth Mountain",
		"prov": "CA",
		"town": "Mammoth Lakes",
		"region": "sierra",
		"lat": 37.63912,
		"lon": -119.02053,
		"baseLat": 37.64406,
		"baseLon": -119.00178,
		"top": 3359,
		"base": 2457,
		"runs": 162,
		"levels": {
			"easy": 21,
			"intermediate": 68,
			"advanced": 35,
			"expert": 37,
			"unrated": 1
		},
		"mix": {
			"easy": .16,
			"intermediate": .52,
			"advanced": .16,
			"expert": .12,
			"unrated": .04
		},
		"lifts": {
			"chair": 22,
			"gondola": 3,
			"surface": 1,
			"carpet": 1
		},
		"longestRun": 3485,
		"litRuns": 0,
		"site": "https://www.mammothmountain.com/",
		"statusFeed": "runs",
		"season": {
			"open": "11-05",
			"close": "04-15",
			"set": true
		},
		"price": {
			"currency": "USD",
			"season": "unknown",
			"sources": [],
			"checked": "2026-12-28"
		},
		"passes": ["Ikon"],
		"part": 33
	},
	{
		"id": "badgerpass",
		"name": "Badger Pass",
		"prov": "CA",
		"town": null,
		"region": "sierra",
		"lat": 37.65775,
		"lon": -119.66243,
		"baseLat": 37.66189,
		"baseLon": -119.66467,
		"top": 2376,
		"base": 2203,
		"runs": 10,
		"levels": {
			"easy": 2,
			"intermediate": 5,
			"advanced": 3
		},
		"mix": {
			"easy": .09,
			"intermediate": .69,
			"advanced": .22
		},
		"lifts": {
			"chair": 4,
			"surface": 1
		},
		"longestRun": 1079,
		"litRuns": 0,
		"site": "https://www.travelyosemite.com/winter/badger-pass-ski-area/",
		"statusFeed": "none",
		"season": {
			"open": "12-01",
			"close": "04-15"
		},
		"price": {
			"currency": "USD",
			"season": "unknown",
			"sources": [],
			"checked": "2026-12-28"
		},
		"passes": [],
		"part": 33
	},
	{
		"id": "june",
		"name": "June Mountain",
		"prov": "CA",
		"town": "June Lake",
		"region": "sierra",
		"lat": 37.75502,
		"lon": -119.07452,
		"baseLat": 37.76792,
		"baseLon": -119.08976,
		"top": 3088,
		"base": 2309,
		"runs": 31,
		"levels": {
			"easy": 5,
			"intermediate": 11,
			"advanced": 8,
			"expert": 7
		},
		"mix": {
			"easy": .22,
			"intermediate": .47,
			"advanced": .16,
			"expert": .15
		},
		"lifts": { "chair": 6 },
		"longestRun": 2433,
		"litRuns": 0,
		"site": "https://www.junemountain.com/",
		"statusFeed": "runs",
		"season": {
			"open": "12-12",
			"close": "04-04",
			"set": true
		},
		"price": {
			"currency": "USD",
			"season": "unknown",
			"sources": [],
			"checked": "2026-12-28"
		},
		"passes": ["Ikon"],
		"part": 33,
		"cams": "https://www.junemountain.com/mountain-information/live-cams"
	},
	{
		"id": "dodgeridge",
		"name": "Dodge Ridge",
		"prov": "CA",
		"town": null,
		"region": "sierra",
		"lat": 38.191,
		"lon": -119.9388,
		"baseLat": 38.18918,
		"baseLon": -119.95739,
		"top": 2482,
		"base": 2001,
		"runs": 64,
		"levels": {
			"easy": 5,
			"intermediate": 27,
			"advanced": 28,
			"expert": 4
		},
		"mix": {
			"easy": .07,
			"intermediate": .52,
			"advanced": .39,
			"expert": .02
		},
		"lifts": {
			"chair": 7,
			"surface": 1,
			"carpet": 3
		},
		"longestRun": 2228,
		"litRuns": 0,
		"site": "https://dodgeridge.com/",
		"statusFeed": "none",
		"season": {
			"open": "11-21",
			"close": "04-15",
			"set": true
		},
		"price": {
			"currency": "USD",
			"adult": 159,
			"season": "unknown",
			"sources": ["https://dodgeridge.com/lift-tickets/"],
			"checked": "2026-12-28",
			"child": 79
		},
		"passes": ["Indy"],
		"part": 33,
		"cams": "https://dodgeridge.com/webcams/"
	},
	{
		"id": "bearvalley",
		"name": "Bear Valley",
		"prov": "CA",
		"town": "Bear Valley",
		"region": "sierra",
		"lat": 38.48371,
		"lon": -120.05281,
		"baseLat": 38.50038,
		"baseLon": -120.05166,
		"top": 2585,
		"base": 2018,
		"runs": 95,
		"levels": {
			"easy": 7,
			"intermediate": 23,
			"advanced": 59,
			"expert": 4,
			"unrated": 2
		},
		"mix": {
			"easy": .07,
			"intermediate": .32,
			"advanced": .57,
			"expert": .02,
			"unrated": .02
		},
		"lifts": {
			"chair": 7,
			"carpet": 1
		},
		"longestRun": 1790,
		"litRuns": 0,
		"site": "https://www.bearvalley.com/",
		"statusFeed": "none",
		"season": {
			"open": "11-21",
			"close": "04-15",
			"set": true
		},
		"price": {
			"currency": "USD",
			"adult": 149,
			"season": "2026-27",
			"sources": ["https://www.bearvalley.com/tickets"],
			"checked": "2026-12-28",
			"child": 79
		},
		"passes": ["Indy"],
		"part": 33,
		"cams": "https://www.bearvalley.com/webcam"
	},
	{
		"id": "kirkwood",
		"name": "Kirkwood",
		"prov": "CA",
		"town": "Kirkwood",
		"region": "sierra",
		"lat": 38.67385,
		"lon": -120.06466,
		"baseLat": 38.68333,
		"baseLon": -120.06797,
		"top": 2884,
		"base": 2381,
		"runs": 75,
		"levels": {
			"easy": 8,
			"intermediate": 18,
			"advanced": 32,
			"expert": 17
		},
		"mix": {
			"easy": .11,
			"intermediate": .34,
			"advanced": .4,
			"expert": .14
		},
		"lifts": {
			"chair": 10,
			"surface": 1,
			"carpet": 1
		},
		"longestRun": 1794,
		"litRuns": 0,
		"site": "https://www.kirkwood.com/",
		"statusFeed": "none",
		"season": {
			"open": "11-23",
			"close": "04-25",
			"set": true
		},
		"price": {
			"currency": "USD",
			"season": "unknown",
			"sources": [],
			"checked": "2026-12-28"
		},
		"passes": ["Epic"],
		"part": 33
	},
	{
		"id": "sierraattahoe",
		"name": "Sierra-at-Tahoe",
		"prov": "CA",
		"town": null,
		"region": "sierra",
		"lat": 38.79615,
		"lon": -120.07897,
		"baseLat": 38.80058,
		"baseLon": -120.07903,
		"top": 2693,
		"base": 2030,
		"runs": 49,
		"levels": {
			"easy": 16,
			"intermediate": 19,
			"advanced": 11,
			"expert": 3
		},
		"mix": {
			"easy": .36,
			"intermediate": .34,
			"advanced": .29,
			"expert": .02
		},
		"lifts": {
			"chair": 9,
			"carpet": 3
		},
		"longestRun": 3878,
		"litRuns": 0,
		"site": "https://www.sierraattahoe.com/",
		"statusFeed": "none",
		"season": {
			"open": "11-25",
			"close": "04-15",
			"set": true
		},
		"price": {
			"currency": "USD",
			"adult": 191,
			"season": "2026-27",
			"sources": ["https://sierraattahoe.com/lift-tickets/"],
			"checked": "2026-12-28",
			"child": 79
		},
		"passes": ["Ikon"],
		"part": 33,
		"cams": "https://sierraattahoe.com/live-cams/"
	},
	{
		"id": "heavenly",
		"name": "Heavenly",
		"prov": "NV",
		"town": "Kingsbury",
		"region": "sierra",
		"lat": 38.93972,
		"lon": -119.91196,
		"baseLat": 38.93446,
		"baseLon": -119.94012,
		"top": 3034,
		"base": 2025,
		"runs": 129,
		"levels": {
			"easy": 9,
			"intermediate": 55,
			"advanced": 35,
			"expert": 29,
			"unrated": 1
		},
		"mix": {
			"easy": .07,
			"intermediate": .58,
			"advanced": .23,
			"expert": .12
		},
		"lifts": {
			"chair": 18,
			"gondola": 3,
			"surface": 1,
			"carpet": 3
		},
		"longestRun": 3697,
		"litRuns": 0,
		"site": "https://www.skiheavenly.com/",
		"statusFeed": "none",
		"season": {
			"open": "12-01",
			"close": "04-15"
		},
		"price": {
			"currency": "USD",
			"season": "unknown",
			"sources": [],
			"checked": "2026-12-28"
		},
		"passes": ["Epic"],
		"part": 33
	},
	{
		"id": "homewood",
		"name": "Homewood",
		"prov": "CA",
		"town": "Tahoma",
		"region": "sierra",
		"lat": 39.07741,
		"lon": -120.17337,
		"baseLat": 39.08646,
		"baseLon": -120.16152,
		"top": 2402,
		"base": 1903,
		"runs": 65,
		"levels": {
			"easy": 4,
			"intermediate": 33,
			"advanced": 25,
			"expert": 3
		},
		"mix": {
			"easy": .15,
			"intermediate": .51,
			"advanced": .3,
			"expert": .04
		},
		"lifts": {
			"chair": 4,
			"surface": 2,
			"carpet": 1
		},
		"longestRun": 2769,
		"litRuns": 0,
		"site": "https://skihomewood.com/",
		"statusFeed": "none",
		"season": {
			"open": "12-11",
			"close": "04-15",
			"set": true
		},
		"price": {
			"currency": "USD",
			"season": "unknown",
			"sources": [],
			"checked": "2026-12-28"
		},
		"passes": [],
		"part": 33,
		"cams": "https://skihomewood.com/webcams/"
	},
	{
		"id": "palisadestahoemeadows",
		"name": "Alpine Meadows",
		"prov": "CA",
		"town": null,
		"region": "sierra",
		"lat": 39.16536,
		"lon": -120.23759,
		"baseLat": 39.16507,
		"baseLon": -120.23678,
		"top": 2588,
		"base": 2089,
		"runs": 101,
		"levels": {
			"easy": 3,
			"intermediate": 46,
			"advanced": 31,
			"expert": 21
		},
		"mix": {
			"easy": .08,
			"intermediate": .54,
			"advanced": .25,
			"expert": .13
		},
		"lifts": {
			"chair": 11,
			"gondola": 1,
			"carpet": 2
		},
		"longestRun": 1423,
		"litRuns": 0,
		"site": "https://www.palisadestahoe.com",
		"statusFeed": "runs",
		"season": {
			"open": "11-25",
			"close": "04-15"
		},
		"price": {
			"currency": "USD",
			"season": "unknown",
			"sources": [],
			"checked": "2026-12-28"
		},
		"passes": ["Ikon"],
		"part": 34,
		"cams": "https://www.palisadestahoe.com/mountain-information/webcams"
	},
	{
		"id": "palisadestahoeolympicv",
		"name": "Palisades Tahoe",
		"prov": "CA",
		"town": null,
		"region": "sierra",
		"lat": 39.19238,
		"lon": -120.25102,
		"baseLat": 39.19595,
		"baseLon": -120.22997,
		"top": 2665,
		"base": 1890,
		"runs": 139,
		"levels": {
			"easy": 15,
			"intermediate": 47,
			"advanced": 64,
			"expert": 13
		},
		"mix": {
			"easy": .11,
			"intermediate": .41,
			"advanced": .44,
			"expert": .05
		},
		"lifts": {
			"chair": 21,
			"gondola": 2,
			"carpet": 5
		},
		"longestRun": 3447,
		"litRuns": 0,
		"site": "https://www.palisadestahoe.com",
		"statusFeed": "runs",
		"season": {
			"open": "11-21",
			"close": "04-15",
			"set": true
		},
		"price": {
			"currency": "USD",
			"season": "unknown",
			"sources": [],
			"checked": "2026-12-28"
		},
		"passes": ["Ikon"],
		"part": 34,
		"cams": "https://www.palisadestahoe.com/mountain-information/webcams"
	},
	{
		"id": "diamondpeak",
		"name": "Diamond Peak",
		"prov": "NV",
		"town": "Incline Village",
		"region": "sierra",
		"lat": 39.25422,
		"lon": -119.91413,
		"baseLat": 39.25364,
		"baseLon": -119.92063,
		"top": 2597,
		"base": 2052,
		"runs": 29,
		"levels": {
			"easy": 5,
			"intermediate": 10,
			"advanced": 13,
			"expert": 1
		},
		"mix": {
			"easy": .16,
			"intermediate": .38,
			"advanced": .37,
			"expert": .08
		},
		"lifts": { "chair": 6 },
		"longestRun": 1238,
		"litRuns": 0,
		"site": "https://www.diamondpeak.com/",
		"statusFeed": "none",
		"season": {
			"open": "12-03",
			"close": "04-15"
		},
		"price": {
			"currency": "USD",
			"adult": 199,
			"season": "2026-27",
			"sources": ["https://www.diamondpeak.com/tickets-passes-rentals/lift-tickets/"],
			"checked": "2026-12-28",
			"weekday": 149
		},
		"passes": [],
		"part": 34,
		"cams": "https://www.diamondpeak.com/the-mountain/web-cams/"
	},
	{
		"id": "northstarattahoe",
		"name": "Northstar",
		"prov": "CA",
		"town": null,
		"region": "sierra",
		"lat": 39.2588,
		"lon": -120.13714,
		"baseLat": 39.27401,
		"baseLon": -120.11945,
		"top": 2624,
		"base": 1921,
		"runs": 92,
		"levels": {
			"easy": 10,
			"intermediate": 51,
			"advanced": 30,
			"unrated": 1
		},
		"mix": {
			"easy": .08,
			"intermediate": .59,
			"advanced": .32,
			"unrated": .01
		},
		"lifts": {
			"chair": 11,
			"gondola": 2,
			"surface": 1,
			"carpet": 3
		},
		"longestRun": 2460,
		"litRuns": 0,
		"site": "https://www.northstarcalifornia.com/",
		"statusFeed": "none",
		"season": {
			"open": "11-20",
			"close": "04-15",
			"set": true
		},
		"price": {
			"currency": "USD",
			"season": "unknown",
			"sources": [],
			"checked": "2026-12-28"
		},
		"passes": ["Epic"],
		"part": 34
	},
	{
		"id": "sugarbowl",
		"name": "Sugar Bowl",
		"prov": "CA",
		"town": null,
		"region": "sierra",
		"lat": 39.30069,
		"lon": -120.33567,
		"baseLat": 39.30653,
		"baseLon": -120.33297,
		"top": 2550,
		"base": 2107,
		"runs": 110,
		"levels": {
			"easy": 17,
			"intermediate": 43,
			"advanced": 29,
			"expert": 21
		},
		"mix": {
			"easy": .16,
			"intermediate": .46,
			"advanced": .25,
			"expert": .13,
			"unrated": .01
		},
		"lifts": {
			"chair": 9,
			"gondola": 1,
			"surface": 1,
			"carpet": 2
		},
		"longestRun": 1272,
		"litRuns": 0,
		"site": "https://www.sugarbowl.com/",
		"statusFeed": "none",
		"season": {
			"open": "11-27",
			"close": "04-15",
			"set": true
		},
		"price": {
			"currency": "USD",
			"adult": 249,
			"season": "2026-27",
			"sources": ["https://www.sugarbowl.com/blackfriday"],
			"checked": "2026-12-28",
			"weekday": 189,
			"child": 139
		},
		"passes": ["Mountain Collective"],
		"part": 34,
		"cams": "https://www.sugarbowl.com/webcams"
	},
	{
		"id": "sodasprings",
		"name": "Soda Springs",
		"prov": "CA",
		"town": "Soda Springs",
		"region": "sierra",
		"lat": 39.31811,
		"lon": -120.38477,
		"baseLat": 39.32188,
		"baseLon": -120.38256,
		"top": 2228,
		"base": 2064,
		"runs": 18,
		"levels": {
			"easy": 9,
			"intermediate": 3,
			"advanced": 5,
			"unrated": 1
		},
		"mix": {
			"easy": .52,
			"intermediate": .12,
			"advanced": .33,
			"unrated": .03
		},
		"lifts": {
			"chair": 2,
			"surface": 1,
			"carpet": 2
		},
		"longestRun": 968,
		"litRuns": 0,
		"site": "https://www.skisodasprings.com/",
		"statusFeed": "none",
		"season": {
			"open": "12-01",
			"close": "04-15"
		},
		"price": {
			"currency": "USD",
			"season": "unknown",
			"sources": [],
			"checked": "2026-12-28"
		},
		"passes": [],
		"part": 34
	},
	{
		"id": "rosetahoe",
		"name": "Mt. Rose Ski Tahoe",
		"prov": "NV",
		"town": null,
		"region": "sierra",
		"lat": 39.31938,
		"lon": -119.88378,
		"baseLat": 39.32796,
		"baseLon": -119.88464,
		"top": 2915,
		"base": 2419,
		"runs": 75,
		"levels": {
			"easy": 20,
			"intermediate": 16,
			"advanced": 27,
			"expert": 12
		},
		"mix": {
			"easy": .24,
			"intermediate": .31,
			"advanced": .3,
			"expert": .14,
			"unrated": .01
		},
		"lifts": {
			"chair": 6,
			"carpet": 2
		},
		"longestRun": 1309,
		"litRuns": 0,
		"site": "https://skirose.com/",
		"statusFeed": "none",
		"season": {
			"open": "11-06",
			"close": "04-15"
		},
		"price": {
			"currency": "USD",
			"season": "unknown",
			"sources": [],
			"checked": "2026-12-28"
		},
		"passes": [],
		"part": 34,
		"cams": "https://skirose.com/the-mountain-web-cams/"
	},
	{
		"id": "donnerranch",
		"name": "Donner Ski Ranch",
		"prov": "CA",
		"town": null,
		"region": "sierra",
		"lat": 39.32315,
		"lon": -120.33855,
		"baseLat": 39.3178,
		"baseLon": -120.32949,
		"top": 2363,
		"base": 2146,
		"runs": 50,
		"levels": {
			"easy": 16,
			"intermediate": 19,
			"advanced": 15
		},
		"mix": {
			"easy": .38,
			"intermediate": .41,
			"advanced": .21
		},
		"lifts": {
			"chair": 6,
			"carpet": 2
		},
		"longestRun": 1286,
		"litRuns": 0,
		"site": "https://www.donnerskiranch.com/",
		"statusFeed": "none",
		"season": {
			"open": "12-11",
			"close": "04-15",
			"set": true
		},
		"price": {
			"currency": "USD",
			"adult": 119,
			"season": "2026-27",
			"sources": ["https://www.donnerskiranch.com/pricing"],
			"checked": "2026-12-28",
			"weekday": 69,
			"child": 69
		},
		"passes": ["Indy"],
		"part": 34,
		"cams": "https://www.donnerskiranch.com/webcams"
	},
	{
		"id": "boreal",
		"name": "Boreal",
		"prov": "CA",
		"town": null,
		"region": "sierra",
		"lat": 39.33135,
		"lon": -120.34831,
		"baseLat": 39.33595,
		"baseLon": -120.34944,
		"top": 2346,
		"base": 2186,
		"runs": 27,
		"levels": {
			"easy": 7,
			"intermediate": 9,
			"advanced": 10,
			"expert": 1
		},
		"mix": {
			"easy": .35,
			"intermediate": .43,
			"advanced": .21,
			"expert": .01
		},
		"lifts": {
			"chair": 6,
			"carpet": 1
		},
		"longestRun": 1644,
		"litRuns": 4,
		"site": "https://www.rideboreal.com/winter",
		"statusFeed": "none",
		"season": {
			"open": "11-20",
			"close": "04-15",
			"set": true
		},
		"price": {
			"currency": "USD",
			"season": "unknown",
			"sources": [],
			"checked": "2026-12-28"
		},
		"passes": [],
		"part": 34
	},
	{
		"id": "tahoedonnerdownhill",
		"name": "Tahoe Donner",
		"prov": "CA",
		"town": "Truckee",
		"region": "sierra",
		"lat": 39.35096,
		"lon": -120.26362,
		"baseLat": 39.35379,
		"baseLon": -120.25936,
		"top": 2218,
		"base": 2070,
		"runs": 17,
		"levels": {
			"easy": 3,
			"intermediate": 11,
			"advanced": 3
		},
		"mix": {
			"easy": .4,
			"intermediate": .5,
			"advanced": .1
		},
		"lifts": {
			"chair": 2,
			"carpet": 2
		},
		"longestRun": 1885,
		"litRuns": 0,
		"site": "https://www.tahoedonner.com/",
		"statusFeed": "none",
		"season": {
			"open": "12-11",
			"close": "04-15",
			"set": true
		},
		"price": {
			"currency": "USD",
			"adult": 129,
			"season": "2026-27",
			"sources": ["https://www.tahoedonner.com/amenities/amenities/downhill-ski/tickets-passes-rental/day-tickets/"],
			"checked": "2026-12-28",
			"child": 82
		},
		"passes": [],
		"part": 35,
		"cams": "https://www.tahoedonner.com/community/webcams/webcams/"
	},
	{
		"id": "shastapark",
		"name": "Mt. Shasta Ski Park",
		"prov": "CA",
		"town": null,
		"region": "sierra",
		"lat": 41.33291,
		"lon": -122.19731,
		"baseLat": 41.32103,
		"baseLon": -122.20272,
		"top": 2298,
		"base": 1666,
		"runs": 32,
		"levels": {
			"easy": 7,
			"intermediate": 12,
			"advanced": 11,
			"expert": 2
		},
		"mix": {
			"easy": .22,
			"intermediate": .36,
			"advanced": .34,
			"expert": .08
		},
		"lifts": {
			"chair": 4,
			"carpet": 2
		},
		"longestRun": 1436,
		"litRuns": 0,
		"site": "https://www.skipark.com/",
		"statusFeed": "none",
		"season": {
			"open": "12-19",
			"close": "04-15"
		},
		"price": {
			"currency": "USD",
			"season": "unknown",
			"sources": [],
			"checked": "2026-12-28"
		},
		"passes": ["Indy"],
		"part": 35,
		"cams": "https://www.skipark.com/winter/conditions"
	},
	{
		"id": "eaglecrest",
		"name": "Eaglecrest",
		"prov": "AK",
		"town": "Juneau",
		"region": "cascades",
		"lat": 58.26734,
		"lon": -134.51097,
		"baseLat": 58.27656,
		"baseLon": -134.51639,
		"top": 790,
		"base": 352,
		"runs": 37,
		"levels": {
			"easy": 10,
			"intermediate": 16,
			"advanced": 10,
			"expert": 1
		},
		"mix": {
			"easy": .34,
			"intermediate": .42,
			"advanced": .23,
			"expert": .01
		},
		"lifts": { "chair": 3 },
		"longestRun": 2256,
		"litRuns": 0,
		"site": "https://skieaglecrest.com/",
		"statusFeed": "none",
		"season": {
			"open": "12-01",
			"close": "04-15",
			"shut": "2026-12-28",
			"days": [
				0,
				3,
				4,
				5,
				6
			]
		},
		"price": {
			"currency": "USD",
			"adult": 85,
			"season": "unknown",
			"sources": ["https://skieaglecrest.com/lift-tickets/"],
			"checked": "2026-12-28",
			"child": 42
		},
		"passes": ["Indy"],
		"part": 35,
		"cams": "https://skieaglecrest.com/conditions/#webcams"
	},
	{
		"id": "eyak",
		"name": "Mount Eyak",
		"prov": "AK",
		"town": "Cordova",
		"region": "cascades",
		"lat": 60.55207,
		"lon": -145.74059,
		"baseLat": 60.54958,
		"baseLon": -145.74943,
		"top": 373,
		"base": 125,
		"runs": 14,
		"levels": {
			"easy": 3,
			"intermediate": 7,
			"advanced": 4
		},
		"mix": {
			"easy": .2,
			"intermediate": .63,
			"advanced": .17
		},
		"lifts": {
			"chair": 1,
			"surface": 1
		},
		"longestRun": 1023,
		"litRuns": 0,
		"site": "https://www.mteyak.org/",
		"statusFeed": "none",
		"season": {
			"open": "12-01",
			"close": "04-15"
		},
		"price": {
			"currency": "USD",
			"season": "unknown",
			"sources": [],
			"checked": "2026-12-28"
		},
		"passes": ["Indy"],
		"part": 35
	},
	{
		"id": "alyeska",
		"name": "Alyeska",
		"prov": "AK",
		"town": "Anchorage",
		"region": "cascades",
		"lat": 60.96228,
		"lon": -149.08615,
		"baseLat": 60.96013,
		"baseLon": -149.11152,
		"top": 838,
		"base": 81,
		"runs": 92,
		"levels": {
			"easy": 5,
			"intermediate": 32,
			"advanced": 31,
			"expert": 24
		},
		"mix": {
			"easy": .06,
			"intermediate": .35,
			"advanced": .36,
			"expert": .23
		},
		"lifts": {
			"chair": 4,
			"gondola": 1,
			"carpet": 2
		},
		"longestRun": 2043,
		"litRuns": 1,
		"site": "https://www.alyeskaresort.com/",
		"statusFeed": "none",
		"season": {
			"open": "11-28",
			"close": "04-15"
		},
		"price": {
			"currency": "USD",
			"season": "unknown",
			"sources": [],
			"checked": "2026-12-28"
		},
		"passes": ["Ikon"],
		"part": 35
	},
	{
		"id": "hilltop",
		"name": "Hilltop",
		"prov": "AK",
		"town": "Anchorage",
		"region": "cascades",
		"lat": 61.14092,
		"lon": -149.73796,
		"baseLat": 61.14096,
		"baseLon": -149.7437,
		"top": 237,
		"base": 147,
		"runs": 13,
		"levels": {
			"easy": 6,
			"intermediate": 3,
			"advanced": 4
		},
		"mix": {
			"easy": .52,
			"intermediate": .29,
			"advanced": .19
		},
		"lifts": {
			"chair": 1,
			"surface": 1
		},
		"longestRun": 582,
		"litRuns": 0,
		"site": "https://www.hilltopskiarea.org/",
		"statusFeed": "none",
		"season": {
			"open": "12-15",
			"close": "04-15",
			"set": true
		},
		"price": {
			"currency": "USD",
			"season": "unknown",
			"sources": [],
			"checked": "2026-12-28"
		},
		"passes": ["Indy"],
		"part": 35,
		"cams": "https://www.hilltopskiarea.org/webcam-1"
	},
	{
		"id": "arcticvalley",
		"name": "Arctic Valley",
		"prov": "AK",
		"town": "Anchorage",
		"region": "cascades",
		"lat": 61.25,
		"lon": -149.5215,
		"baseLat": 61.24724,
		"baseLon": -149.53262,
		"top": 1190,
		"base": 772,
		"runs": 21,
		"levels": {
			"easy": 1,
			"intermediate": 12,
			"advanced": 8
		},
		"mix": {
			"easy": .02,
			"intermediate": .7,
			"advanced": .29
		},
		"lifts": {
			"chair": 2,
			"surface": 1
		},
		"longestRun": 1139,
		"litRuns": 0,
		"site": "https://arcticvalley.org/",
		"statusFeed": "none",
		"season": {
			"open": "12-12",
			"close": "04-11",
			"set": true,
			"days": [0, 6]
		},
		"price": {
			"currency": "USD",
			"adult": 67,
			"season": "unknown",
			"sources": ["https://arcticvalley.org/product/weekday-lift-ticket-public/"],
			"checked": "2026-12-28",
			"weekday": 52
		},
		"passes": ["Indy"],
		"part": 35
	},
	{
		"id": "birchhill",
		"name": "Birch Hill",
		"prov": "AK",
		"town": "Fairbanks",
		"region": "cascades",
		"lat": 64.86158,
		"lon": -147.62668,
		"baseLat": 64.85904,
		"baseLon": -147.62023,
		"top": 306,
		"base": 142,
		"runs": 12,
		"levels": {
			"easy": 2,
			"intermediate": 6,
			"advanced": 4
		},
		"mix": {
			"easy": .18,
			"intermediate": .46,
			"advanced": .34,
			"unrated": .02
		},
		"lifts": {
			"chair": 1,
			"surface": 1,
			"carpet": 1
		},
		"longestRun": 872,
		"litRuns": 3,
		"site": "https://wainwright.armymwr.com/programs/birch-hill-ski-snowboard-area",
		"statusFeed": "none",
		"season": {
			"open": "12-01",
			"close": "04-15",
			"shut": "2026-12-28",
			"days": [
				0,
				5,
				6
			]
		},
		"price": {
			"currency": "USD",
			"adult": 52,
			"season": "unknown",
			"sources": ["https://wainwright.armymwr.com/programs/birch-hill-ski-snowboard-area"],
			"checked": "2026-12-28",
			"child": 40
		},
		"passes": [],
		"part": 35
	},
	{
		"id": "landaurora",
		"name": "Ski Land",
		"prov": "AK",
		"town": null,
		"region": "cascades",
		"lat": 65.05144,
		"lon": -147.41038,
		"baseLat": 65.05551,
		"baseLon": -147.40935,
		"top": 750,
		"base": 430,
		"runs": 44,
		"levels": {
			"easy": 12,
			"intermediate": 19,
			"advanced": 13
		},
		"mix": {
			"easy": .29,
			"intermediate": .53,
			"advanced": .18
		},
		"lifts": { "chair": 1 },
		"longestRun": 1443,
		"litRuns": 0,
		"site": "https://skilandfairbanks.com/",
		"statusFeed": "none",
		"season": {
			"open": "12-01",
			"close": "04-15",
			"days": [
				0,
				1,
				5,
				6
			]
		},
		"price": {
			"currency": "USD",
			"adult": 59,
			"season": "unknown",
			"sources": ["https://skilandfairbanks.com/rates/"],
			"checked": "2026-12-28",
			"child": 39
		},
		"passes": ["Indy"],
		"part": 35
	}
];
// server/weather.ts
/**
* One shared copy of the forecast for every visitor, so the free weather service sees a few requests for the hills people are looking at, not one set per person.
* Only our own hill list is ever requested; callers choose a part number and nothing else. A part is about a dozen neighbours, so nobody downloads the continent.
*/
const WAIT = 3e5, BUSY = 65e3;
/** Whole km/h, visibility to 100 m, freezing level to 10 m, and nothing sent twice. About half the size on the wire. */
function slim(s, b) {
	const step = {
		wind_speed_10m: 1,
		wind_gusts_10m: 1,
		visibility: 100,
		freezing_level_height: 10
	};
	const cut = (p) => ({
		utc_offset_seconds: p.utc_offset_seconds,
		hourly: Object.fromEntries(Object.entries(p.hourly).map(([k, v]) => [k, step[k] ? v.map((x) => x === null ? null : Math.round(x / step[k]) * step[k]) : v]))
	});
	const top = cut(s), low = cut(b), h = low.hourly;
	for (const k of [
		"time",
		"visibility",
		"freezing_level_height"
	]) if (JSON.stringify(h[k]) === JSON.stringify(top.hourly[k])) delete h[k];
	return {
		s: top,
		b: low
	};
}
function createWeatherHandler(o = {}) {
	const resorts = o.resorts ?? resorts_default, now = o.now ?? Date.now;
	const dir = o.cacheDir !== void 0 ? o.cacheDir : process.env.VERCEL ? null : (0, node_path.join)(process.cwd(), ".cache");
	const mem = /* @__PURE__ */ new Map(), failed = /* @__PURE__ */ new Map(), busy = /* @__PURE__ */ new Map(), parts = /* @__PURE__ */ new Map();
	resorts.forEach((r, i) => {
		const n = r.part ?? Math.floor(i / 25);
		parts.set(n, [...parts.get(n) ?? [], r]);
	});
	const file = (n) => (0, node_path.join)(dir, `weather-${n}.json`);
	const same = (n, p) => {
		const h = parts.get(n);
		return p.hills.length === h.length && h.every((r, i) => p.hills[i].id === r.id && p.hills[i].key === pointKey(r));
	};
	async function refresh(n) {
		if (!mem.has(n) && dir) try {
			const p = JSON.parse(await (0, node_fs_promises.readFile)(file(n), "utf8"));
			if (same(n, p)) mem.set(n, p);
		} catch {}
		const have = mem.get(n);
		if (have && now() - have.at < 72e5 || now() - (failed.get(n) ?? -1e400) < 3e5) return;
		try {
			const h = parts.get(n), get = o.fetch ?? fetch, extra = get(buildUrl(h, true), { signal: AbortSignal.timeout(15e3) }).then((x) => x.ok ? x.json() : null).catch(() => null);
			const res = await get(buildUrl(h), { signal: AbortSignal.timeout(15e3) });
			if (res.status === 429) {
				failed.set(n, now() - WAIT + BUSY);
				return;
			}
			if (!res.ok) throw new Error(`HTTP ${res.status}`);
			let pts = await res.json();
			if (!Array.isArray(pts) || pts.length !== h.length * 2 || !pts.every((p) => p?.hourly?.time?.length && Number.isFinite(p.utc_offset_seconds))) throw new Error("unexpected answer");
			pts = mergeExtra(pts, await extra);
			const part = {
				at: now(),
				hills: h.map((r, i) => ({
					id: r.id,
					key: pointKey(r),
					...slim(pts[2 * i], pts[2 * i + 1])
				}))
			};
			mem.set(n, part);
			failed.delete(n);
			if (dir) try {
				await (0, node_fs_promises.mkdir)(dir, { recursive: true });
				await (0, node_fs_promises.writeFile)(file(n), JSON.stringify(part));
			} catch {}
		} catch {
			failed.set(n, now());
		}
	}
	return async function handle(part) {
		const n = /^\d{1,3}$/.test(part) ? Number(part) : -1;
		if (!parts.has(n)) return {
			code: 404,
			body: { error: "No such part" }
		};
		let job = busy.get(n);
		if (!job) {
			job = refresh(n).finally(() => busy.delete(n));
			busy.set(n, job);
		}
		await job;
		const p = mem.get(n);
		return p && now() - p.at < 432e5 ? {
			code: 200,
			body: p
		} : {
			code: 503,
			body: { error: "Weather is not available right now" }
		};
	};
}
const handleWeather = createWeatherHandler();
// api/weather.ts
async function handler(req, res) {
	const r = await handleWeather(new URL(req.url ?? "/", "http://x").searchParams.get("part") ?? "");
	res.statusCode = r.code;
	res.setHeader("content-type", "application/json");
	res.setHeader("cache-control", r.code === 200 ? "public, max-age=300, s-maxage=7200, stale-while-revalidate=36000" : "no-store");
	res.end(JSON.stringify(r.body));
}
module.exports = handler;
