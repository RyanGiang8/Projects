let node_fs_promises = require("node:fs/promises");
let node_path = require("node:path");
// src/engine/weather.ts
const VARS = [
	"temperature_2m",
	"apparent_temperature",
	"wet_bulb_temperature_2m",
	"precipitation",
	"rain",
	"snowfall",
	"freezing_level_height",
	"wind_speed_10m",
	"wind_gusts_10m",
	"visibility",
	"weather_code"
];
/**
* Two requests. The main one uses Environment Canada's model: against 16 hills' own 7-day snow reports on 2026-12-27 the service's
* default (a US model in the West) was typically off by about 4 times, this one with the density below by about 1.6 times.
* That model has no visibility or freezing level, so those two come from the default.
*/
const EXTRA = ["freezing_level_height", "visibility"];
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
	return `https://api.open-meteo.com/v1/forecast?latitude=${col(0)}&longitude=${col(1)}&elevation=${col(2)}&hourly=${vars.join(",")}&past_days=7&forecast_days=7&timezone=auto${extra ? "" : "&models=gem_seamless"}`;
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
	"gem1",
	r.lat,
	r.lon,
	r.top,
	r.base
].join();
// public/data/resorts.json
var resorts_default = [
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
		"vertical": 1597,
		"runs": 574,
		"levels": {
			"easy": 90,
			"intermediate": 144,
			"advanced": 176,
			"expert": 102,
			"park": 0,
			"unrated": 62
		},
		"mix": {
			"easy": .225,
			"intermediate": .37,
			"advanced": .294,
			"expert": .108,
			"park": 0,
			"unrated": .003
		},
		"lifts": {
			"chair": 17,
			"gondola": 9,
			"surface": 1,
			"carpet": 9
		},
		"longestRun": 5724,
		"litRuns": 0,
		"lidar": .09,
		"site": "https://www.whistlerblackcomb.com",
		"reportUrl": "https://www.whistlerblackcomb.com/the-mountain/mountain-conditions/terrain-and-lift-status.aspx",
		"statusFeed": "none",
		"statusNote": "This hill doesn't share run status in a form we can read.",
		"season": {
			"open": "11-25",
			"close": "04-20"
		},
		"price": {
			"currency": "CAD",
			"adult": 345,
			"youth": 293,
			"child": 173,
			"senior": 311,
			"rentalSki": null,
			"rentalBoard": null,
			"lesson": null,
			"seasonPass": null,
			"note": "weekend; weekday 317. Via OnTheSnow (updated 2026-11-10); window/online not stated; online prices vary by date",
			"season": "2026-27",
			"sources": ["https://www.onthesnow.com/british-columbia/whistler-blackcomb/lift-tickets"],
			"checked": "2026-12-27",
			"weekday": 317
		},
		"passes": ["Epic"]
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
		"vertical": 602,
		"runs": 65,
		"levels": {
			"easy": 9,
			"intermediate": 24,
			"advanced": 19,
			"expert": 13,
			"park": 0,
			"unrated": 0
		},
		"mix": {
			"easy": .218,
			"intermediate": .405,
			"advanced": .23,
			"expert": .131,
			"park": 0,
			"unrated": .016
		},
		"lifts": {
			"chair": 6,
			"gondola": 0,
			"surface": 0,
			"carpet": 0
		},
		"longestRun": 2216,
		"litRuns": 23,
		"lidar": .5,
		"site": "https://cypressmountain.com/",
		"reportUrl": "https://cypressmountain.com/mountain-report",
		"statusFeed": "none",
		"statusNote": "This hill doesn't share run status in a form we can read.",
		"season": {
			"open": "12-10",
			"close": "04-05"
		},
		"price": {
			"currency": "CAD",
			"adult": 119,
			"youth": 85,
			"child": 53,
			"senior": 87,
			"rentalSki": null,
			"rentalBoard": null,
			"lesson": null,
			"seasonPass": 799,
			"note": "full day adult, official site; OnTheSnow weekend column shows a lower 95",
			"season": "2026-27",
			"sources": ["https://cypressmountain.com/lift-tickets", "https://www.onthesnow.com/british-columbia/cypress-mountain/lift-tickets"],
			"checked": "2026-12-27",
			"weekday": null
		},
		"passes": ["Ikon"]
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
		"base": 860,
		"vertical": 342,
		"runs": 47,
		"levels": {
			"easy": 9,
			"intermediate": 22,
			"advanced": 8,
			"expert": 8,
			"park": 0,
			"unrated": 0
		},
		"mix": {
			"easy": .154,
			"intermediate": .551,
			"advanced": .197,
			"expert": .094,
			"park": 0,
			"unrated": .004
		},
		"lifts": {
			"chair": 4,
			"gondola": 2,
			"surface": 1,
			"carpet": 1
		},
		"longestRun": 1143,
		"litRuns": 17,
		"lidar": .2,
		"site": "https://www.grousemountain.com/",
		"reportUrl": "https://www.grousemountain.com/",
		"statusFeed": "runs",
		"season": {
			"open": "12-10",
			"close": "04-05"
		},
		"price": {
			"currency": "CAD",
			"adult": 89,
			"youth": 69,
			"child": 49,
			"senior": 79,
			"rentalSki": null,
			"rentalBoard": null,
			"lesson": null,
			"seasonPass": null,
			"note": "weekday figure, only column listed",
			"season": "2026-27",
			"sources": ["https://www.onthesnow.com/british-columbia/grouse-mountain/lift-tickets"],
			"checked": "2026-12-27",
			"weekday": null
		},
		"passes": ["Ikon"]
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
		"vertical": 317,
		"runs": 44,
		"levels": {
			"easy": 7,
			"intermediate": 23,
			"advanced": 11,
			"expert": 0,
			"park": 0,
			"unrated": 3
		},
		"mix": {
			"easy": .265,
			"intermediate": .513,
			"advanced": .203,
			"expert": 0,
			"park": 0,
			"unrated": .019
		},
		"lifts": {
			"chair": 3,
			"gondola": 0,
			"surface": 1,
			"carpet": 1
		},
		"longestRun": 1586,
		"litRuns": 18,
		"lidar": .11,
		"site": "https://www.mountseymour.com/",
		"reportUrl": "https://www.mountseymour.com/",
		"statusFeed": "runs",
		"season": {
			"open": "12-10",
			"close": "04-05"
		},
		"price": {
			"currency": "CAD",
			"adult": 94,
			"youth": 59,
			"child": 37,
			"senior": 59,
			"rentalSki": null,
			"rentalBoard": null,
			"lesson": null,
			"seasonPass": null,
			"note": "weekend highest; weekday 49; 2025-26 data",
			"season": "2025-26",
			"sources": ["https://www.onthesnow.com/british-columbia/mount-seymour/lift-tickets"],
			"checked": "2026-12-27",
			"weekday": 49
		},
		"passes": []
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
		"vertical": 341,
		"runs": 38,
		"levels": {
			"easy": 7,
			"intermediate": 10,
			"advanced": 17,
			"expert": 3,
			"park": 0,
			"unrated": 1
		},
		"mix": {
			"easy": .252,
			"intermediate": .339,
			"advanced": .332,
			"expert": .048,
			"park": 0,
			"unrated": .028
		},
		"lifts": {
			"chair": 3,
			"gondola": 0,
			"surface": 0,
			"carpet": 2
		},
		"longestRun": 1316,
		"litRuns": 0,
		"lidar": 1,
		"site": "https://sasquatchmountain.ca/",
		"reportUrl": "https://sasquatchmountain.ca/mountain-report/",
		"statusFeed": "none",
		"statusNote": "This hill doesn't share run status in a form we can read.",
		"season": {
			"open": "12-10",
			"close": "04-05"
		},
		"price": {
			"currency": "CAD",
			"adult": 99,
			"youth": 89,
			"child": 79,
			"senior": 99,
			"rentalSki": null,
			"rentalBoard": null,
			"lesson": null,
			"seasonPass": 799,
			"note": "Fri-Sun; Mon-Thu 69; before tax",
			"season": "2026-27",
			"sources": ["https://www.onthesnow.com/british-columbia/hemlock-valley-resort/lift-tickets"],
			"checked": "2026-12-27",
			"weekday": 69
		},
		"passes": ["Indy"]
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
		"vertical": 423,
		"runs": 37,
		"levels": {
			"easy": 10,
			"intermediate": 12,
			"advanced": 15,
			"expert": 0,
			"park": 0,
			"unrated": 0
		},
		"mix": {
			"easy": .314,
			"intermediate": .319,
			"advanced": .367,
			"expert": 0,
			"park": 0,
			"unrated": 0
		},
		"lifts": {
			"chair": 2,
			"gondola": 0,
			"surface": 2,
			"carpet": 1
		},
		"longestRun": 1455,
		"litRuns": 0,
		"lidar": 0,
		"site": "https://www.manningpark.com/",
		"reportUrl": "https://www.manningpark.com/",
		"statusFeed": "none",
		"statusNote": "This hill's terms ask apps not to reuse its report, so we link to it instead.",
		"season": {
			"open": "12-10",
			"close": "04-05"
		},
		"price": {
			"currency": "CAD",
			"adult": 79,
			"youth": 59,
			"child": 59,
			"senior": 49,
			"rentalSki": null,
			"rentalBoard": null,
			"lesson": null,
			"seasonPass": 699,
			"note": "weekend; weekday 64",
			"season": "2026-27",
			"sources": ["https://www.onthesnow.com/british-columbia/manning-park-resort/lift-tickets"],
			"checked": "2026-12-27",
			"weekday": 64
		},
		"passes": ["Indy"]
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
		"vertical": 750,
		"runs": 106,
		"levels": {
			"easy": 27,
			"intermediate": 41,
			"advanced": 34,
			"expert": 4,
			"park": 0,
			"unrated": 0
		},
		"mix": {
			"easy": .299,
			"intermediate": .404,
			"advanced": .273,
			"expert": .022,
			"park": 0,
			"unrated": .001
		},
		"lifts": {
			"chair": 10,
			"gondola": 1,
			"surface": 2,
			"carpet": 2
		},
		"longestRun": 3480,
		"litRuns": 7,
		"lidar": 0,
		"site": "https://www.bigwhite.com/",
		"reportUrl": "https://www.bigwhite.com/",
		"statusFeed": "runs",
		"season": {
			"open": "11-25",
			"close": "04-20"
		},
		"price": {
			"currency": "CAD",
			"adult": 174,
			"youth": 149,
			"child": 119,
			"senior": 149,
			"rentalSki": null,
			"rentalBoard": null,
			"lesson": null,
			"seasonPass": 1869,
			"note": "weekend window; weekday 159; holiday peak 239; online from 124; before GST",
			"season": "2026-27",
			"sources": ["https://www.onthesnow.com/british-columbia/big-white/lift-tickets", "https://www.bigwhite.com/season-passes"],
			"checked": "2026-12-27",
			"weekday": 159
		},
		"passes": ["Indy"]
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
		"vertical": 738,
		"runs": 150,
		"levels": {
			"easy": 25,
			"intermediate": 53,
			"advanced": 48,
			"expert": 22,
			"park": 0,
			"unrated": 2
		},
		"mix": {
			"easy": .295,
			"intermediate": .389,
			"advanced": .217,
			"expert": .094,
			"park": 0,
			"unrated": .005
		},
		"lifts": {
			"chair": 5,
			"gondola": 1,
			"surface": 1,
			"carpet": 4
		},
		"longestRun": 5263,
		"litRuns": 7,
		"lidar": .29,
		"site": "https://www.skisilverstar.com/",
		"reportUrl": "https://www.skisilverstar.com/the-mountain/weather-conditions/snow-report-forecast",
		"statusFeed": "none",
		"statusNote": "This hill doesn't share run status in a form we can read.",
		"season": {
			"open": "11-25",
			"close": "04-20"
		},
		"price": {
			"currency": "CAD",
			"adult": 189,
			"youth": 139,
			"child": 99,
			"senior": 149,
			"rentalSki": null,
			"rentalBoard": null,
			"lesson": null,
			"seasonPass": 1949,
			"note": "weekend; weekday 149",
			"season": "2026-27",
			"sources": ["https://www.onthesnow.com/british-columbia/silver-star/lift-tickets"],
			"checked": "2026-12-27",
			"weekday": 149
		},
		"passes": ["Ikon"]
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
		"vertical": 881,
		"runs": 183,
		"levels": {
			"easy": 32,
			"intermediate": 68,
			"advanced": 68,
			"expert": 13,
			"park": 0,
			"unrated": 2
		},
		"mix": {
			"easy": .24,
			"intermediate": .438,
			"advanced": .256,
			"expert": .062,
			"park": 0,
			"unrated": .004
		},
		"lifts": {
			"chair": 8,
			"gondola": 0,
			"surface": 2,
			"carpet": 3
		},
		"longestRun": 5026,
		"litRuns": 1,
		"lidar": 0,
		"site": "https://www.sunpeaksresort.com/",
		"reportUrl": "https://www.sunpeaksresort.com/",
		"statusFeed": "runs",
		"season": {
			"open": "11-25",
			"close": "04-20"
		},
		"price": {
			"currency": "CAD",
			"adult": 209,
			"youth": 167,
			"child": 105,
			"senior": 167,
			"rentalSki": null,
			"rentalBoard": null,
			"lesson": null,
			"seasonPass": 1969,
			"note": "one adult price weekday/weekend",
			"season": "2026-27",
			"sources": ["https://www.onthesnow.com/british-columbia/sun-peaks/lift-tickets"],
			"checked": "2026-12-27",
			"weekday": null
		},
		"passes": ["Ikon", "Mountain Collective"]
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
		"vertical": 564,
		"runs": 64,
		"levels": {
			"easy": 13,
			"intermediate": 21,
			"advanced": 24,
			"expert": 6,
			"park": 0,
			"unrated": 0
		},
		"mix": {
			"easy": .296,
			"intermediate": .367,
			"advanced": .275,
			"expert": .062,
			"park": 0,
			"unrated": 0
		},
		"lifts": {
			"chair": 2,
			"gondola": 0,
			"surface": 1,
			"carpet": 1
		},
		"longestRun": 4460,
		"litRuns": 0,
		"lidar": .16,
		"site": "https://apexresort.com/",
		"reportUrl": "https://apexresort.com/",
		"statusFeed": "none",
		"statusNote": "This hill doesn't share run status in a form we can read.",
		"season": {
			"open": "11-25",
			"close": "04-20"
		},
		"price": {
			"currency": "CAD",
			"adult": 128,
			"youth": 106,
			"child": 78,
			"senior": 106,
			"rentalSki": null,
			"rentalBoard": null,
			"lesson": null,
			"seasonPass": 1755,
			"note": "same weekday/weekend; child is age 8-12",
			"season": "2026-27",
			"sources": ["https://www.onthesnow.com/british-columbia/apex-mountain/lift-tickets"],
			"checked": "2026-12-27",
			"weekday": null
		},
		"passes": ["Indy"]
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
		"vertical": 1710,
		"runs": 82,
		"levels": {
			"easy": 13,
			"intermediate": 27,
			"advanced": 32,
			"expert": 9,
			"park": 0,
			"unrated": 1
		},
		"mix": {
			"easy": .333,
			"intermediate": .33,
			"advanced": .288,
			"expert": .049,
			"park": 0,
			"unrated": 0
		},
		"lifts": {
			"chair": 3,
			"gondola": 2,
			"surface": 0,
			"carpet": 2
		},
		"longestRun": 12344,
		"litRuns": 0,
		"lidar": 1,
		"site": "https://www.revelstokemountainresort.com/",
		"reportUrl": "https://www.revelstokemountainresort.com/",
		"statusFeed": "runs",
		"season": {
			"open": "11-25",
			"close": "04-20"
		},
		"price": {
			"currency": "CAD",
			"adult": 229,
			"youth": 169,
			"child": 78,
			"senior": 169,
			"rentalSki": null,
			"rentalBoard": null,
			"lesson": null,
			"seasonPass": null,
			"note": "window, peak 2026-12-24 to 2027-03-14; early/late 207; plus tax",
			"season": "2026-27",
			"sources": ["https://www.revelstokemountainresort.com/mountain/lift-ticket-rates"],
			"checked": "2026-12-27",
			"weekday": null
		},
		"passes": [
			"Ikon",
			"Mountain Collective",
			"Sunshine Super Card"
		]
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
		"vertical": 1161,
		"runs": 58,
		"levels": {
			"easy": 7,
			"intermediate": 14,
			"advanced": 26,
			"expert": 11,
			"park": 0,
			"unrated": 0
		},
		"mix": {
			"easy": .323,
			"intermediate": .301,
			"advanced": .333,
			"expert": .043,
			"park": 0,
			"unrated": 0
		},
		"lifts": {
			"chair": 3,
			"gondola": 1,
			"surface": 0,
			"carpet": 1
		},
		"longestRun": 7143,
		"litRuns": 0,
		"lidar": .84,
		"site": "https://kickinghorseresort.com/",
		"reportUrl": "https://kickinghorseresort.com/",
		"statusFeed": "runs",
		"season": {
			"open": "11-25",
			"close": "04-20"
		},
		"price": {
			"currency": "CAD",
			"adult": 195,
			"youth": 146,
			"child": 78,
			"senior": 156,
			"rentalSki": null,
			"rentalBoard": null,
			"lesson": null,
			"seasonPass": 2599,
			"note": "same weekday/weekend",
			"season": "2026-27",
			"sources": ["https://www.onthesnow.com/british-columbia/kicking-horse/lift-tickets"],
			"checked": "2026-12-27",
			"weekday": null
		},
		"passes": []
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
		"vertical": 1038,
		"runs": 138,
		"levels": {
			"easy": 18,
			"intermediate": 47,
			"advanced": 45,
			"expert": 27,
			"park": 0,
			"unrated": 1
		},
		"mix": {
			"easy": .205,
			"intermediate": .43,
			"advanced": .262,
			"expert": .096,
			"park": 0,
			"unrated": .008
		},
		"lifts": {
			"chair": 7,
			"gondola": 0,
			"surface": 2,
			"carpet": 1
		},
		"longestRun": 4780,
		"litRuns": 0,
		"lidar": .91,
		"site": "https://www.skifernie.com",
		"reportUrl": "https://www.skifernie.com",
		"statusFeed": "runs",
		"season": {
			"open": "11-25",
			"close": "04-20"
		},
		"price": {
			"currency": "CAD",
			"adult": 162,
			"youth": null,
			"child": null,
			"senior": null,
			"rentalSki": null,
			"rentalBoard": null,
			"lesson": null,
			"seasonPass": 2599,
			"note": "same weekday/weekend; other ages not listed",
			"season": "2026-27",
			"sources": ["https://www.onthesnow.com/british-columbia/fernie-alpine/lift-tickets"],
			"checked": "2026-12-27",
			"weekday": null
		},
		"passes": []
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
		"vertical": 671,
		"runs": 65,
		"levels": {
			"easy": 11,
			"intermediate": 21,
			"advanced": 33,
			"expert": 0,
			"park": 0,
			"unrated": 0
		},
		"mix": {
			"easy": .312,
			"intermediate": .36,
			"advanced": .328,
			"expert": 0,
			"park": 0,
			"unrated": 0
		},
		"lifts": {
			"chair": 3,
			"gondola": 0,
			"surface": 1,
			"carpet": 1
		},
		"longestRun": 5625,
		"litRuns": 0,
		"lidar": .24,
		"site": "https://www.skikimberley.com",
		"reportUrl": "https://www.skikimberley.com",
		"statusFeed": "runs",
		"season": {
			"open": "11-25",
			"close": "04-20"
		},
		"price": {
			"currency": "CAD",
			"adult": 135,
			"youth": 101,
			"child": 54,
			"senior": 108,
			"rentalSki": null,
			"rentalBoard": null,
			"lesson": null,
			"seasonPass": 1679,
			"note": "same weekday/weekend",
			"season": "2026-27",
			"sources": ["https://www.onthesnow.com/british-columbia/kimberley/lift-tickets"],
			"checked": "2026-12-27",
			"weekday": null
		},
		"passes": []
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
		"vertical": 1216,
		"runs": 143,
		"levels": {
			"easy": 16,
			"intermediate": 51,
			"advanced": 32,
			"expert": 42,
			"park": 0,
			"unrated": 2
		},
		"mix": {
			"easy": .084,
			"intermediate": .446,
			"advanced": .223,
			"expert": .234,
			"park": 0,
			"unrated": .012
		},
		"lifts": {
			"chair": 6,
			"gondola": 1,
			"surface": 1,
			"carpet": 2
		},
		"longestRun": 3338,
		"litRuns": 0,
		"lidar": .34,
		"site": "https://www.panoramaresort.com",
		"reportUrl": "https://www.panoramaresort.com",
		"statusFeed": "runs",
		"season": {
			"open": "11-25",
			"close": "04-20"
		},
		"price": {
			"currency": "CAD",
			"adult": 209,
			"youth": 179,
			"child": 95,
			"senior": 179,
			"rentalSki": 73,
			"rentalBoard": null,
			"lesson": null,
			"seasonPass": 2499,
			"note": "same weekday/weekend",
			"season": "2026-27",
			"sources": ["https://www.onthesnow.com/british-columbia/panorama-mountain/lift-tickets", "https://www.panoramaresort.com/explore/ski-rentals"],
			"checked": "2026-12-27",
			"weekday": null
		},
		"passes": [
			"Ikon",
			"Mountain Collective",
			"Lake Louise Plus Card"
		]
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
		"vertical": 867,
		"runs": 103,
		"levels": {
			"easy": 20,
			"intermediate": 33,
			"advanced": 27,
			"expert": 22,
			"park": 0,
			"unrated": 1
		},
		"mix": {
			"easy": .31,
			"intermediate": .349,
			"advanced": .207,
			"expert": .133,
			"park": 0,
			"unrated": 0
		},
		"lifts": {
			"chair": 6,
			"gondola": 0,
			"surface": 1,
			"carpet": 1
		},
		"longestRun": 4333,
		"litRuns": 0,
		"lidar": 0,
		"site": "https://www.redresort.com/",
		"reportUrl": "https://www.redresort.com/",
		"statusFeed": "summary",
		"season": {
			"open": "11-25",
			"close": "04-20"
		},
		"price": {
			"currency": "CAD",
			"adult": 190,
			"youth": 79,
			"child": 38,
			"senior": 99.46,
			"rentalSki": null,
			"rentalBoard": null,
			"lesson": null,
			"seasonPass": 1968,
			"note": "weekend (age 25-64); weekday 133. Youth (13-24), child, senior are weekday",
			"season": "2026-27",
			"sources": ["https://www.onthesnow.com/british-columbia/red-resort/lift-tickets"],
			"checked": "2026-12-27",
			"weekday": 133
		},
		"passes": ["Ikon"]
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
		"vertical": 665,
		"runs": 95,
		"levels": {
			"easy": 10,
			"intermediate": 28,
			"advanced": 48,
			"expert": 9,
			"park": 0,
			"unrated": 0
		},
		"mix": {
			"easy": .11,
			"intermediate": .444,
			"advanced": .38,
			"expert": .05,
			"park": 0,
			"unrated": .016
		},
		"lifts": {
			"chair": 4,
			"gondola": 0,
			"surface": 1,
			"carpet": 0
		},
		"longestRun": 3245,
		"litRuns": 0,
		"lidar": .22,
		"site": "https://www.skiwhitewater.com/",
		"reportUrl": "https://www.skiwhitewater.com/",
		"statusFeed": "none",
		"statusNote": "This hill's terms ask apps not to reuse its report, so we link to it instead.",
		"season": {
			"open": "11-25",
			"close": "04-20"
		},
		"price": {
			"currency": "CAD",
			"adult": 159,
			"youth": 119,
			"child": 80,
			"senior": 143,
			"rentalSki": null,
			"rentalBoard": null,
			"lesson": null,
			"seasonPass": null,
			"note": "window 2026/27, before GST; online saves 5-10%+",
			"season": "2026-27",
			"sources": ["https://whitewatermountainresort.com/tickets-passes/lift-tickets/"],
			"checked": "2026-12-27",
			"weekday": null
		},
		"passes": []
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
		"vertical": 487,
		"runs": 114,
		"levels": {
			"easy": 14,
			"intermediate": 34,
			"advanced": 34,
			"expert": 19,
			"park": 0,
			"unrated": 13
		},
		"mix": {
			"easy": .175,
			"intermediate": .335,
			"advanced": .196,
			"expert": .104,
			"park": 0,
			"unrated": .19
		},
		"lifts": {
			"chair": 5,
			"gondola": 0,
			"surface": 5,
			"carpet": 0
		},
		"longestRun": 1954,
		"litRuns": 53,
		"lidar": 0,
		"site": "https://www.mountwashington.ca",
		"reportUrl": "https://www.mountwashington.ca",
		"statusFeed": "runs",
		"season": {
			"open": "11-25",
			"close": "04-20"
		},
		"price": {
			"currency": "CAD",
			"adult": 149,
			"youth": 119,
			"child": 79,
			"senior": 119,
			"rentalSki": 64,
			"rentalBoard": 64,
			"lesson": null,
			"seasonPass": 1349,
			"note": "weekend; weekday 129. Rental is one-day package, ski or board",
			"season": "2026-27",
			"sources": ["https://www.onthesnow.com/canada/mt-washington-alpine-resort/lift-tickets", "https://www.mountwashington.ca/purchase/rentals-lessons/alpine-equipment-rentals.html"],
			"checked": "2026-12-27",
			"weekday": 129
		},
		"passes": ["Indy"]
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
		"vertical": 990,
		"runs": 161,
		"levels": {
			"easy": 21,
			"intermediate": 30,
			"advanced": 75,
			"expert": 33,
			"park": 0,
			"unrated": 2
		},
		"mix": {
			"easy": .29,
			"intermediate": .217,
			"advanced": .389,
			"expert": .101,
			"park": 0,
			"unrated": .004
		},
		"lifts": {
			"chair": 9,
			"gondola": 1,
			"surface": 0,
			"carpet": 3
		},
		"longestRun": 4087,
		"litRuns": 0,
		"lidar": 0,
		"site": "https://www.skilouise.com/",
		"reportUrl": "https://www.skilouise.com/",
		"statusFeed": "summary",
		"season": {
			"open": "11-25",
			"close": "04-20"
		},
		"price": {
			"currency": "CAD",
			"adult": 203,
			"youth": 147,
			"child": 83,
			"senior": 147,
			"rentalSki": null,
			"rentalBoard": null,
			"lesson": null,
			"seasonPass": 1749,
			"note": "same weekday/weekend",
			"season": "2026-27",
			"sources": ["https://www.onthesnow.com/alberta/lake-louise/lift-tickets"],
			"checked": "2026-12-27",
			"weekday": null
		},
		"passes": [
			"Ikon",
			"Mountain Collective",
			"Lake Louise Plus Card"
		]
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
		"vertical": 1013,
		"runs": 166,
		"levels": {
			"easy": 27,
			"intermediate": 33,
			"advanced": 64,
			"expert": 42,
			"park": 0,
			"unrated": 0
		},
		"mix": {
			"easy": .258,
			"intermediate": .24,
			"advanced": .341,
			"expert": .162,
			"park": 0,
			"unrated": 0
		},
		"lifts": {
			"chair": 9,
			"gondola": 3,
			"surface": 0,
			"carpet": 1
		},
		"longestRun": 3766,
		"litRuns": 0,
		"lidar": 0,
		"site": "https://www.skibanff.com",
		"reportUrl": "https://www.skibanff.com",
		"statusFeed": "runs",
		"season": {
			"open": "11-25",
			"close": "04-20"
		},
		"price": {
			"currency": "CAD",
			"adult": 195,
			"youth": 145,
			"child": 80,
			"senior": 145,
			"rentalSki": 63,
			"rentalBoard": null,
			"lesson": null,
			"seasonPass": 1899,
			"note": "high season; before GST. Rental 63 is ski package, season not stated on page",
			"season": "2026-27",
			"sources": ["https://www.onthesnow.com/alberta/sunshine-village/lift-tickets", "https://skibanff.com/ski-ride/lessons-rentals/rental-shop/ski-rental"],
			"checked": "2026-12-27",
			"weekday": null
		},
		"passes": [
			"Ikon",
			"Mountain Collective",
			"Sunshine Super Card"
		]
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
		"vertical": 472,
		"runs": 76,
		"levels": {
			"easy": 24,
			"intermediate": 17,
			"advanced": 35,
			"expert": 0,
			"park": 0,
			"unrated": 0
		},
		"mix": {
			"easy": .368,
			"intermediate": .276,
			"advanced": .351,
			"expert": 0,
			"park": 0,
			"unrated": .005
		},
		"lifts": {
			"chair": 4,
			"gondola": 0,
			"surface": 0,
			"carpet": 3
		},
		"longestRun": 1841,
		"litRuns": 3,
		"lidar": 0,
		"site": "https://www.banffnorquay.com/",
		"reportUrl": "https://banffnorquay.com/conditions/",
		"statusFeed": "none",
		"statusNote": "This hill's terms ask apps not to reuse its report, so we link to it instead.",
		"season": {
			"open": "11-25",
			"close": "04-20"
		},
		"price": {
			"currency": "CAD",
			"adult": 139,
			"youth": 105,
			"child": 54,
			"senior": null,
			"rentalSki": 58,
			"rentalBoard": null,
			"lesson": null,
			"seasonPass": 1229,
			"note": "2025-26 window (online 125) from official site; OnTheSnow shows 184.30 (dated 2025-08). Rental 58 full-day ski, season unstated. Pass is 2026-27",
			"season": "2025-26",
			"sources": [
				"https://banffnorquay.com/winter/lift-tickets",
				"https://www.onthesnow.com/alberta/ski-banff-norquay/lift-tickets",
				"https://banffnorquay.com/rentals"
			],
			"checked": "2026-12-27",
			"weekday": null
		},
		"passes": ["Ikon"]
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
		"vertical": 772,
		"runs": 51,
		"levels": {
			"easy": 9,
			"intermediate": 27,
			"advanced": 11,
			"expert": 4,
			"park": 0,
			"unrated": 0
		},
		"mix": {
			"easy": .182,
			"intermediate": .502,
			"advanced": .264,
			"expert": .051,
			"park": 0,
			"unrated": 0
		},
		"lifts": {
			"chair": 4,
			"gondola": 0,
			"surface": 1,
			"carpet": 2
		},
		"longestRun": 2655,
		"litRuns": 0,
		"lidar": 0,
		"site": "https://www.skinakiska.com",
		"reportUrl": "https://www.skinakiska.com",
		"statusFeed": "runs",
		"season": {
			"open": "11-25",
			"close": "04-20"
		},
		"price": {
			"currency": "CAD",
			"adult": 158,
			"youth": 118,
			"child": 63,
			"senior": 126,
			"rentalSki": null,
			"rentalBoard": null,
			"lesson": null,
			"seasonPass": null,
			"note": "full day, one price listed",
			"season": "2026-27",
			"sources": ["https://www.onthesnow.com/alberta/nakiska-ski-area/lift-tickets"],
			"checked": "2026-12-27",
			"weekday": null
		},
		"passes": []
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
		"vertical": 783,
		"runs": 96,
		"levels": {
			"easy": 15,
			"intermediate": 18,
			"advanced": 39,
			"expert": 23,
			"park": 0,
			"unrated": 1
		},
		"mix": {
			"easy": .217,
			"intermediate": .184,
			"advanced": .418,
			"expert": .158,
			"park": 0,
			"unrated": .023
		},
		"lifts": {
			"chair": 6,
			"gondola": 0,
			"surface": 0,
			"carpet": 0
		},
		"longestRun": 1855,
		"litRuns": 0,
		"lidar": .15,
		"site": "https://www.skimarmot.com",
		"reportUrl": "https://www.skimarmot.com",
		"statusFeed": "none",
		"statusNote": "This hill doesn't share run status in a form we can read.",
		"season": {
			"open": "11-25",
			"close": "04-20"
		},
		"price": {
			"currency": "CAD",
			"adult": 165,
			"youth": 133,
			"child": 58,
			"senior": 133,
			"rentalSki": null,
			"rentalBoard": null,
			"lesson": null,
			"seasonPass": 1750,
			"note": "date-based range 139-165",
			"season": "2026-27",
			"sources": ["https://www.onthesnow.com/alberta/marmot-basin/lift-tickets"],
			"checked": "2026-12-27",
			"weekday": null
		},
		"passes": [
			"Mountain Collective",
			"Sunshine Super Card",
			"Marmot Escape Card"
		]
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
		"vertical": 850,
		"runs": 154,
		"levels": {
			"easy": 21,
			"intermediate": 33,
			"advanced": 76,
			"expert": 13,
			"park": 0,
			"unrated": 11
		},
		"mix": {
			"easy": .256,
			"intermediate": .194,
			"advanced": .4,
			"expert": .094,
			"park": 0,
			"unrated": .057
		},
		"lifts": {
			"chair": 5,
			"gondola": 0,
			"surface": 1,
			"carpet": 0
		},
		"longestRun": 2487,
		"litRuns": 0,
		"lidar": .83,
		"site": "https://www.skicastle.ca",
		"reportUrl": "https://www.skicastle.ca",
		"statusFeed": "summary",
		"season": {
			"open": "11-25",
			"close": "04-20"
		},
		"price": {
			"currency": "CAD",
			"adult": 163,
			"youth": 111,
			"child": 68,
			"senior": 130,
			"rentalSki": null,
			"rentalBoard": null,
			"lesson": null,
			"seasonPass": 1489,
			"note": "weekend; weekday 146",
			"season": "2026-27",
			"sources": ["https://www.onthesnow.com/alberta/castle-mountain/lift-tickets"],
			"checked": "2026-12-27",
			"weekday": 146
		},
		"passes": ["Indy", "Lake Louise Plus Card"]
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
		"vertical": 220,
		"runs": 51,
		"levels": {
			"easy": 14,
			"intermediate": 19,
			"advanced": 8,
			"expert": 10,
			"park": 0,
			"unrated": 0
		},
		"mix": {
			"easy": .197,
			"intermediate": .466,
			"advanced": .172,
			"expert": .156,
			"park": 0,
			"unrated": .01
		},
		"lifts": {
			"chair": 7,
			"gondola": 0,
			"surface": 1,
			"carpet": 5
		},
		"longestRun": 1573,
		"litRuns": 45,
		"lidar": 1,
		"site": "https://www.bluemountain.ca",
		"reportUrl": "https://www.bluemountain.ca/mountain/mountain-report",
		"statusFeed": "none",
		"statusNote": "This hill doesn't share run status in a form we can read.",
		"season": {
			"open": "12-10",
			"close": "03-25"
		},
		"price": {
			"currency": "CAD",
			"adult": 82,
			"youth": 71,
			"child": 71,
			"senior": 71,
			"rentalSki": null,
			"rentalBoard": null,
			"lesson": null,
			"seasonPass": 569,
			"note": "weekend; weekday 67; before HST; likely dynamic pricing. Pass is age 23-64 price from Dec 11",
			"season": "2026-27",
			"sources": ["https://www.onthesnow.com/ontario/blue-mountain/lift-tickets"],
			"checked": "2026-12-27",
			"weekday": 67
		},
		"passes": ["Ikon"]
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
		"vertical": 213,
		"runs": 20,
		"levels": {
			"easy": 6,
			"intermediate": 9,
			"advanced": 5,
			"expert": 0,
			"park": 0,
			"unrated": 0
		},
		"mix": {
			"easy": .315,
			"intermediate": .429,
			"advanced": .257,
			"expert": 0,
			"park": 0,
			"unrated": 0
		},
		"lifts": {
			"chair": 2,
			"gondola": 0,
			"surface": 0,
			"carpet": 1
		},
		"longestRun": 1991,
		"litRuns": 0,
		"lidar": 1,
		"site": "https://www.calabogie.com/",
		"reportUrl": "https://www.calabogie.com/trail-status/",
		"statusFeed": "none",
		"statusNote": "This hill doesn't share run status in a form we can read.",
		"season": {
			"open": "12-10",
			"close": "03-25"
		},
		"price": {
			"currency": "CAD",
			"adult": 62,
			"youth": 45,
			"child": 45,
			"senior": 55,
			"rentalSki": 63.32,
			"rentalBoard": 51.98,
			"lesson": 99,
			"seasonPass": 639,
			"note": "one day price (18-69). Rental/discover-lesson prices are from an undated official page seen only in search text, plus HST",
			"season": "2026-27",
			"sources": ["https://www.onthesnow.com/ontario/calabogie-peaks/lift-tickets", "https://calabogie.com/ski/ski-equipment"],
			"checked": "2026-12-27",
			"weekday": null
		},
		"passes": ["Indy"]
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
		"vertical": 79,
		"runs": 24,
		"levels": {
			"easy": 8,
			"intermediate": 4,
			"advanced": 3,
			"expert": 0,
			"park": 0,
			"unrated": 9
		},
		"mix": {
			"easy": .475,
			"intermediate": .36,
			"advanced": .165,
			"expert": 0,
			"park": 0,
			"unrated": 0
		},
		"lifts": {
			"chair": 3,
			"gondola": 0,
			"surface": 2,
			"carpet": 1
		},
		"longestRun": 596,
		"litRuns": 10,
		"lidar": 1,
		"site": "https://mountpakenham.com/",
		"reportUrl": "https://mountpakenham.com/",
		"statusFeed": "none",
		"statusNote": "This hill doesn't share run status in a form we can read.",
		"season": {
			"open": "12-10",
			"close": "03-25"
		},
		"price": {
			"currency": "CAD",
			"adult": 52,
			"youth": 49,
			"child": 49,
			"senior": 20,
			"rentalSki": null,
			"rentalBoard": null,
			"lesson": null,
			"seasonPass": null,
			"note": "weekend; weekday 49",
			"season": "2026-27",
			"sources": ["https://www.onthesnow.com/ontario/mt-pakenham/lift-tickets"],
			"checked": "2026-12-27",
			"weekday": 49
		},
		"passes": []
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
		"vertical": 182,
		"runs": 25,
		"levels": {
			"easy": 6,
			"intermediate": 10,
			"advanced": 6,
			"expert": 3,
			"park": 0,
			"unrated": 0
		},
		"mix": {
			"easy": .182,
			"intermediate": .477,
			"advanced": .197,
			"expert": .144,
			"park": 0,
			"unrated": 0
		},
		"lifts": {
			"chair": 5,
			"gondola": 0,
			"surface": 0,
			"carpet": 2
		},
		"longestRun": 1072,
		"litRuns": 21,
		"lidar": 1,
		"site": "https://campfortune.com/",
		"reportUrl": "https://campfortune.com/",
		"statusFeed": "runs",
		"season": {
			"open": "12-10",
			"close": "03-25"
		},
		"price": {
			"currency": "CAD",
			"adult": 67,
			"youth": 45,
			"child": 45,
			"senior": null,
			"rentalSki": 51.5,
			"rentalBoard": 51.5,
			"lesson": null,
			"seasonPass": 857,
			"note": "weekday 67, weekend listed 57 (odd, verify). Rental from official page, season unstated",
			"season": "2026-27",
			"sources": ["https://www.onthesnow.com/quebec/camp-fortune/lift-tickets", "https://campfortune.com/en/rentals/"],
			"checked": "2026-12-27",
			"weekday": null
		},
		"passes": ["Indy"]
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
		"vertical": 192,
		"runs": 21,
		"levels": {
			"easy": 10,
			"intermediate": 6,
			"advanced": 4,
			"expert": 0,
			"park": 1,
			"unrated": 0
		},
		"mix": {
			"easy": .419,
			"intermediate": .319,
			"advanced": .223,
			"expert": 0,
			"park": .039,
			"unrated": 0
		},
		"lifts": {
			"chair": 3,
			"gondola": 0,
			"surface": 0,
			"carpet": 3
		},
		"longestRun": 1248,
		"litRuns": 17,
		"lidar": 1,
		"site": "https://www.sommets.com/en/ski-mountains/sommet-edelweiss/",
		"reportUrl": "https://www.sommets.com/en/ski-mountains/sommet-edelweiss/",
		"statusFeed": "none",
		"statusNote": "This hill doesn't share run status in a form we can read.",
		"season": {
			"open": "12-10",
			"close": "03-25"
		},
		"price": {
			"currency": "CAD",
			"adult": null,
			"youth": null,
			"child": null,
			"senior": null,
			"rentalSki": null,
			"rentalBoard": null,
			"lesson": null,
			"seasonPass": null,
			"note": "no price found",
			"season": "unknown",
			"sources": [],
			"checked": "2026-12-27",
			"weekday": null
		},
		"passes": []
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
		"vertical": 131,
		"runs": 18,
		"levels": {
			"easy": 3,
			"intermediate": 9,
			"advanced": 5,
			"expert": 1,
			"park": 0,
			"unrated": 0
		},
		"mix": {
			"easy": .19,
			"intermediate": .531,
			"advanced": .221,
			"expert": .038,
			"park": 0,
			"unrated": .02
		},
		"lifts": {
			"chair": 3,
			"gondola": 0,
			"surface": 0,
			"carpet": 1
		},
		"longestRun": 724,
		"litRuns": 0,
		"lidar": 1,
		"site": "https://centrevorlage.ca/",
		"reportUrl": "https://centrevorlage.ca/winter/maps-and-conditions/",
		"statusFeed": "none",
		"statusNote": "This hill doesn't share run status in a form we can read.",
		"season": {
			"open": "12-10",
			"close": "03-25"
		},
		"price": {
			"currency": "CAD",
			"adult": 60,
			"youth": 45,
			"child": 45,
			"senior": 43,
			"rentalSki": null,
			"rentalBoard": null,
			"lesson": null,
			"seasonPass": null,
			"note": "weekend; weekday 50",
			"season": "2026-27",
			"sources": ["https://www.onthesnow.com/quebec/vorlage/lift-tickets"],
			"checked": "2026-12-27",
			"weekday": 50
		},
		"passes": ["Indy"]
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
		"vertical": 617,
		"runs": 122,
		"levels": {
			"easy": 28,
			"intermediate": 41,
			"advanced": 38,
			"expert": 15,
			"park": 0,
			"unrated": 0
		},
		"mix": {
			"easy": .296,
			"intermediate": .274,
			"advanced": .316,
			"expert": .111,
			"park": 0,
			"unrated": .003
		},
		"lifts": {
			"chair": 9,
			"gondola": 2,
			"surface": 0,
			"carpet": 4
		},
		"longestRun": 3343,
		"litRuns": 1,
		"lidar": 1,
		"site": "https://www.tremblant.ca",
		"reportUrl": "https://www.tremblant.ca/mountain-village/mountain-report",
		"statusFeed": "none",
		"statusNote": "This hill doesn't share run status in a form we can read.",
		"season": {
			"open": "11-25",
			"close": "04-12"
		},
		"price": {
			"currency": "CAD",
			"adult": 174,
			"youth": 130,
			"child": 99,
			"senior": 150,
			"rentalSki": 99,
			"rentalBoard": 99,
			"lesson": null,
			"seasonPass": 2059,
			"note": "weekend; weekday 148; official high season up to about 195. Rental 1-day package 99 regular, 102-106 high",
			"season": "2026-27",
			"sources": ["https://www.onthesnow.com/quebec/tremblant/lift-tickets", "https://www.tremblant.ca/plan/rentals/ski-snowboard-rentals/complete-ski-set"],
			"checked": "2026-12-27",
			"weekday": 148
		},
		"passes": ["Ikon"]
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
		"vertical": 199,
		"runs": 42,
		"levels": {
			"easy": 7,
			"intermediate": 12,
			"advanced": 15,
			"expert": 8,
			"park": 0,
			"unrated": 0
		},
		"mix": {
			"easy": .254,
			"intermediate": .269,
			"advanced": .339,
			"expert": .138,
			"park": 0,
			"unrated": 0
		},
		"lifts": {
			"chair": 5,
			"gondola": 0,
			"surface": 0,
			"carpet": 2
		},
		"longestRun": 1759,
		"litRuns": 12,
		"lidar": 1,
		"site": "https://www.skimontblanc.com",
		"reportUrl": "https://www.skimontblanc.com/en/conditions-des-sentiers/",
		"statusFeed": "none",
		"statusNote": "This hill doesn't share run status in a form we can read.",
		"season": {
			"open": "12-10",
			"close": "03-25"
		},
		"price": {
			"currency": "CAD",
			"adult": 76.99,
			"youth": null,
			"child": 53.99,
			"senior": 41.99,
			"rentalSki": null,
			"rentalBoard": null,
			"lesson": null,
			"seasonPass": 1289,
			"note": "adult 25-69, weekday column only",
			"season": "2026-27",
			"sources": ["https://www.onthesnow.com/quebec/mont-blanc/lift-tickets"],
			"checked": "2026-12-27",
			"weekday": null
		},
		"passes": []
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
		"base": 197,
		"vertical": 211,
		"runs": 42,
		"levels": {
			"easy": 9,
			"intermediate": 11,
			"advanced": 20,
			"expert": 2,
			"park": 0,
			"unrated": 0
		},
		"mix": {
			"easy": .215,
			"intermediate": .257,
			"advanced": .49,
			"expert": .032,
			"park": 0,
			"unrated": .006
		},
		"lifts": {
			"chair": 9,
			"gondola": 0,
			"surface": 2,
			"carpet": 6
		},
		"longestRun": 1312,
		"litRuns": 38,
		"lidar": 1,
		"site": "https://www.sommets.com/fr/montagne-de-ski/sommet-saint-sauveur/",
		"reportUrl": "https://www.sommets.com/fr/montagne-de-ski/sommet-saint-sauveur/",
		"statusFeed": "summary",
		"season": {
			"open": "11-25",
			"close": "04-12"
		},
		"price": {
			"currency": "CAD",
			"adult": 64.99,
			"youth": 58.99,
			"child": 42.99,
			"senior": null,
			"rentalSki": null,
			"rentalBoard": null,
			"lesson": null,
			"seasonPass": null,
			"note": "weekday; 2025-26 data",
			"season": "2025-26",
			"sources": ["https://www.onthesnow.com/quebec/mont-saint-sauveur/lift-tickets"],
			"checked": "2026-12-27",
			"weekday": null
		},
		"passes": []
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
		"vertical": 625,
		"runs": 77,
		"levels": {
			"easy": 15,
			"intermediate": 36,
			"advanced": 15,
			"expert": 10,
			"park": 0,
			"unrated": 1
		},
		"mix": {
			"easy": .238,
			"intermediate": .466,
			"advanced": .157,
			"expert": .131,
			"park": 0,
			"unrated": .008
		},
		"lifts": {
			"chair": 4,
			"gondola": 1,
			"surface": 2,
			"carpet": 2
		},
		"longestRun": 5215,
		"litRuns": 19,
		"lidar": 1,
		"site": "https://mont-sainte-anne.com/",
		"reportUrl": "https://mont-sainte-anne.com/en/alpine-skiing-snow-conditions/",
		"statusFeed": "none",
		"statusNote": "This hill doesn't share run status in a form we can read.",
		"season": {
			"open": "11-25",
			"close": "04-12"
		},
		"price": {
			"currency": "CAD",
			"adult": 162,
			"youth": 105,
			"child": 75,
			"senior": 139,
			"rentalSki": null,
			"rentalBoard": null,
			"lesson": null,
			"seasonPass": 2189,
			"note": "same weekday/weekend; plus tax",
			"season": "2026-27",
			"sources": ["https://www.onthesnow.com/quebec/mont-sainte-anne/lift-tickets"],
			"checked": "2026-12-27",
			"weekday": null
		},
		"passes": []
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
		"vertical": 342,
		"runs": 46,
		"levels": {
			"easy": 9,
			"intermediate": 13,
			"advanced": 17,
			"expert": 7,
			"park": 0,
			"unrated": 0
		},
		"mix": {
			"easy": .241,
			"intermediate": .273,
			"advanced": .291,
			"expert": .196,
			"park": 0,
			"unrated": 0
		},
		"lifts": {
			"chair": 4,
			"gondola": 0,
			"surface": 0,
			"carpet": 2
		},
		"longestRun": 2470,
		"litRuns": 33,
		"lidar": 1,
		"site": "https://ski-stoneham.com/fr-ca/accueil.aspx",
		"reportUrl": "https://ski-stoneham.com/en/skiing-riding/snow-report/snow-conditions/",
		"statusFeed": "none",
		"statusNote": "This hill doesn't share run status in a form we can read.",
		"season": {
			"open": "11-25",
			"close": "04-12"
		},
		"price": {
			"currency": "CAD",
			"adult": 115,
			"youth": 75,
			"child": 54,
			"senior": 99,
			"rentalSki": null,
			"rentalBoard": null,
			"lesson": null,
			"seasonPass": null,
			"note": "weekday column only",
			"season": "2026-27",
			"sources": ["https://www.onthesnow.com/quebec/stoneham/lift-tickets"],
			"checked": "2026-12-27",
			"weekday": null
		},
		"passes": []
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
		"vertical": 754,
		"runs": 63,
		"levels": {
			"easy": 10,
			"intermediate": 21,
			"advanced": 20,
			"expert": 6,
			"park": 0,
			"unrated": 6
		},
		"mix": {
			"easy": .195,
			"intermediate": .357,
			"advanced": .272,
			"expert": .1,
			"park": 0,
			"unrated": .076
		},
		"lifts": {
			"chair": 3,
			"gondola": 1,
			"surface": 2,
			"carpet": 3
		},
		"longestRun": 2950,
		"litRuns": 0,
		"lidar": 1,
		"site": "https://www.lemassif.com/",
		"reportUrl": "https://www.lemassif.com/",
		"statusFeed": "runs",
		"season": {
			"open": "11-25",
			"close": "04-12"
		},
		"price": {
			"currency": "CAD",
			"adult": 145,
			"youth": 101,
			"child": 72,
			"senior": 130,
			"rentalSki": null,
			"rentalBoard": null,
			"lesson": null,
			"seasonPass": 2389,
			"note": "weekend; weekday 129; senior is 70+",
			"season": "2026-27",
			"sources": ["https://www.onthesnow.com/quebec/le-massif/lift-tickets"],
			"checked": "2026-12-27",
			"weekday": 129
		},
		"passes": ["Ikon", "Mountain Collective"]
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
		"vertical": 364,
		"runs": 118,
		"levels": {
			"easy": 34,
			"intermediate": 34,
			"advanced": 20,
			"expert": 30,
			"park": 0,
			"unrated": 0
		},
		"mix": {
			"easy": .406,
			"intermediate": .324,
			"advanced": .185,
			"expert": .085,
			"park": 0,
			"unrated": 0
		},
		"lifts": {
			"chair": 7,
			"gondola": 1,
			"surface": 0,
			"carpet": 3
		},
		"longestRun": 2048,
		"litRuns": 67,
		"lidar": 1,
		"site": "https://www.bromontmontagne.com/",
		"reportUrl": "https://www.bromontmontagne.com/",
		"statusFeed": "none",
		"statusNote": "This hill's terms ask apps not to reuse its report, so we link to it instead.",
		"season": {
			"open": "11-25",
			"close": "04-12"
		},
		"price": {
			"currency": "CAD",
			"adult": 142,
			"youth": 120,
			"child": 84,
			"senior": 120,
			"rentalSki": null,
			"rentalBoard": null,
			"lesson": null,
			"seasonPass": 1799,
			"note": "weekday column only",
			"season": "2026-27",
			"sources": ["https://www.onthesnow.com/quebec/ski-bromont/lift-tickets"],
			"checked": "2026-12-27",
			"weekday": null
		},
		"passes": ["Mountain Collective"]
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
		"vertical": 475,
		"runs": 35,
		"levels": {
			"easy": 11,
			"intermediate": 11,
			"advanced": 6,
			"expert": 7,
			"park": 0,
			"unrated": 0
		},
		"mix": {
			"easy": .267,
			"intermediate": .372,
			"advanced": .191,
			"expert": .17,
			"park": 0,
			"unrated": 0
		},
		"lifts": {
			"chair": 5,
			"gondola": 0,
			"surface": 0,
			"carpet": 1
		},
		"longestRun": 1505,
		"litRuns": 0,
		"lidar": 1,
		"site": "https://www.owlshead.com",
		"reportUrl": "https://www.owlshead.com",
		"statusFeed": "runs",
		"season": {
			"open": "12-10",
			"close": "03-25"
		},
		"price": {
			"currency": "CAD",
			"adult": 69,
			"youth": null,
			"child": 41,
			"senior": 55,
			"rentalSki": null,
			"rentalBoard": null,
			"lesson": null,
			"seasonPass": 961,
			"note": "weekday; day prices are 2025-26 (updated 2025-11), pass is 2026-27",
			"season": "2025-26",
			"sources": ["https://www.onthesnow.com/quebec/owls-head/lift-tickets"],
			"checked": "2026-12-27",
			"weekday": null
		},
		"passes": ["Indy"]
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
		"vertical": 521,
		"runs": 62,
		"levels": {
			"easy": 23,
			"intermediate": 15,
			"advanced": 9,
			"expert": 15,
			"park": 0,
			"unrated": 0
		},
		"mix": {
			"easy": .322,
			"intermediate": .308,
			"advanced": .119,
			"expert": .251,
			"park": 0,
			"unrated": 0
		},
		"lifts": {
			"chair": 5,
			"gondola": 0,
			"surface": 0,
			"carpet": 3
		},
		"longestRun": 2186,
		"litRuns": 0,
		"lidar": 1,
		"site": "https://montorford.com/",
		"reportUrl": "https://montorford.com/",
		"statusFeed": "runs",
		"season": {
			"open": "11-25",
			"close": "04-12"
		},
		"price": {
			"currency": "CAD",
			"adult": 94,
			"youth": 72,
			"child": 58,
			"senior": 78,
			"rentalSki": null,
			"rentalBoard": null,
			"lesson": null,
			"seasonPass": null,
			"note": "weekend; weekday 89",
			"season": "2026-27",
			"sources": ["https://www.onthesnow.com/quebec/mont-orford/lift-tickets"],
			"checked": "2026-12-27",
			"weekday": 89
		},
		"passes": []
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
		"vertical": 454,
		"runs": 66,
		"levels": {
			"easy": 22,
			"intermediate": 23,
			"advanced": 12,
			"expert": 7,
			"park": 0,
			"unrated": 2
		},
		"mix": {
			"easy": .312,
			"intermediate": .389,
			"advanced": .169,
			"expert": .091,
			"park": 0,
			"unrated": .039
		},
		"lifts": {
			"chair": 9,
			"gondola": 0,
			"surface": 0,
			"carpet": 0
		},
		"longestRun": 3067,
		"litRuns": 0,
		"lidar": 1,
		"site": "https://www.montsutton.com",
		"reportUrl": "https://www.montsutton.com",
		"statusFeed": "runs",
		"season": {
			"open": "11-25",
			"close": "04-12"
		},
		"price": {
			"currency": "CAD",
			"adult": 112,
			"youth": null,
			"child": 63,
			"senior": 83,
			"rentalSki": null,
			"rentalBoard": null,
			"lesson": null,
			"seasonPass": 1359,
			"note": "same weekday/weekend; child is 6-13",
			"season": "2026-27",
			"sources": ["https://www.onthesnow.com/quebec/mont-sutton/lift-tickets"],
			"checked": "2026-12-27",
			"weekday": null
		},
		"passes": ["Indy"]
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
		"vertical": 450,
		"runs": 42,
		"levels": {
			"easy": 5,
			"intermediate": 18,
			"advanced": 12,
			"expert": 7,
			"park": 0,
			"unrated": 0
		},
		"mix": {
			"easy": .21,
			"intermediate": .384,
			"advanced": .281,
			"expert": .115,
			"park": 0,
			"unrated": .009
		},
		"lifts": {
			"chair": 1,
			"gondola": 0,
			"surface": 0,
			"carpet": 2
		},
		"longestRun": 2932,
		"litRuns": 11,
		"lidar": .23,
		"site": "https://www.skimarble.com/",
		"reportUrl": "https://www.skimarble.com/",
		"statusFeed": "none",
		"statusNote": "This hill doesn't share run status in a form we can read.",
		"season": {
			"open": "12-20",
			"close": "03-31"
		},
		"price": {
			"currency": "CAD",
			"adult": 59,
			"youth": 44,
			"child": 44,
			"senior": 49,
			"rentalSki": null,
			"rentalBoard": null,
			"lesson": null,
			"seasonPass": null,
			"note": "full day plus tax (age 22-64); page states no season",
			"season": "unknown",
			"sources": ["https://skimarble.com/day-lift-tickets/"],
			"checked": "2026-12-27",
			"weekday": null
		},
		"passes": ["Indy"]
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
		"vertical": 239,
		"runs": 33,
		"levels": {
			"easy": 4,
			"intermediate": 10,
			"advanced": 18,
			"expert": 1,
			"park": 0,
			"unrated": 0
		},
		"mix": {
			"easy": .239,
			"intermediate": .334,
			"advanced": .398,
			"expert": .029,
			"park": 0,
			"unrated": 0
		},
		"lifts": {
			"chair": 1,
			"gondola": 0,
			"surface": 2,
			"carpet": 0
		},
		"longestRun": 2099,
		"litRuns": 6,
		"lidar": 1,
		"site": "https://www.crabbemountain.com/",
		"reportUrl": "https://www.crabbemountain.com/",
		"statusFeed": "runs",
		"season": {
			"open": "12-20",
			"close": "03-31"
		},
		"price": {
			"currency": "CAD",
			"adult": 59,
			"youth": 52,
			"child": 45,
			"senior": 52,
			"rentalSki": 44,
			"rentalBoard": 44,
			"lesson": 95,
			"seasonPass": null,
			"note": "full day plus HST; page states no season. Lesson = discover package incl. ticket+rental",
			"season": "unknown",
			"sources": ["https://www.crabbemountain.com/lift-tickets", "https://www.crabbemountain.com/daily-lessons/"],
			"checked": "2026-12-27",
			"weekday": null
		},
		"passes": []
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
		"vertical": 197,
		"runs": 13,
		"levels": {
			"easy": 5,
			"intermediate": 4,
			"advanced": 4,
			"expert": 0,
			"park": 0,
			"unrated": 0
		},
		"mix": {
			"easy": .579,
			"intermediate": .162,
			"advanced": .228,
			"expert": .018,
			"park": 0,
			"unrated": .013
		},
		"lifts": {
			"chair": 2,
			"gondola": 0,
			"surface": 2,
			"carpet": 1
		},
		"longestRun": 1658,
		"litRuns": 1,
		"lidar": 1,
		"site": "https://www.poleymountain.com",
		"reportUrl": "https://www.poleymountain.com",
		"statusFeed": "none",
		"statusNote": "This hill doesn't share run status in a form we can read.",
		"season": {
			"open": "12-20",
			"close": "03-31"
		},
		"price": {
			"currency": "CAD",
			"adult": null,
			"youth": null,
			"child": null,
			"senior": null,
			"rentalSki": null,
			"rentalBoard": null,
			"lesson": 90,
			"seasonPass": null,
			"note": "no day price found. Lesson = discover package 90+HST, season unstated",
			"season": "unknown",
			"sources": ["https://poleymountain.com"],
			"checked": "2026-12-27",
			"weekday": null
		},
		"passes": []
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
		"vertical": 164,
		"runs": 11,
		"levels": {
			"easy": 4,
			"intermediate": 7,
			"advanced": 0,
			"expert": 0,
			"park": 0,
			"unrated": 0
		},
		"mix": {
			"easy": .155,
			"intermediate": .845,
			"advanced": 0,
			"expert": 0,
			"park": 0,
			"unrated": 0
		},
		"lifts": {
			"chair": 1,
			"gondola": 0,
			"surface": 1,
			"carpet": 1
		},
		"longestRun": 866,
		"litRuns": 5,
		"lidar": 1,
		"site": "https://www.martock.com/",
		"reportUrl": "https://www.martock.com/",
		"statusFeed": "none",
		"statusNote": "This hill doesn't share run status in a form we can read.",
		"season": {
			"open": "12-20",
			"close": "03-31"
		},
		"price": {
			"currency": "CAD",
			"adult": 65,
			"youth": null,
			"child": 53,
			"senior": null,
			"rentalSki": 50,
			"rentalBoard": null,
			"lesson": null,
			"seasonPass": 399.95,
			"note": "Fri-Sun (60 + 5); Mon-Thu 60; plus HST. Child = junior 15 and under. Rental 50 full package incl helmet; snowboard price not clear",
			"season": "2026-27",
			"sources": ["https://www.martock.com/rates/"],
			"checked": "2026-12-27",
			"weekday": 60
		},
		"passes": []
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
		"vertical": 229,
		"runs": 27,
		"levels": {
			"easy": 8,
			"intermediate": 11,
			"advanced": 6,
			"expert": 1,
			"park": 1,
			"unrated": 0
		},
		"mix": {
			"easy": .461,
			"intermediate": .327,
			"advanced": .171,
			"expert": .027,
			"park": .013,
			"unrated": .002
		},
		"lifts": {
			"chair": 2,
			"gondola": 0,
			"surface": 1,
			"carpet": 0
		},
		"longestRun": 2003,
		"litRuns": 5,
		"lidar": 1,
		"site": "https://skiwentworth.ca/",
		"reportUrl": "https://skiwentworth.ca/snow-report",
		"statusFeed": "none",
		"statusNote": "This hill doesn't share run status in a form we can read.",
		"season": {
			"open": "12-20",
			"close": "03-31"
		},
		"price": {
			"currency": "CAD",
			"adult": 72,
			"youth": 65,
			"child": 45,
			"senior": 65,
			"rentalSki": null,
			"rentalBoard": null,
			"lesson": 120,
			"seasonPass": null,
			"note": "same-day Thu-Sun/holidays; advance 65; Mon-Wed 55; plus HST. Lift+rental combo 100 advance. Lesson = beginner package incl. ticket+rental (from search text)",
			"season": "2026-27",
			"sources": [
				"https://www.skiwentworth.ca/lift-tickets",
				"https://www.skiwentworth.ca/rental-ticket-combo",
				"https://www.skiwentworth.ca/snow-school"
			],
			"checked": "2026-12-27",
			"weekday": 55
		},
		"passes": []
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
		"vertical": 962,
		"runs": 101,
		"levels": {
			"easy": 20,
			"intermediate": 38,
			"advanced": 31,
			"expert": 12,
			"park": 0,
			"unrated": 0
		},
		"mix": {
			"easy": .204,
			"intermediate": .362,
			"advanced": .306,
			"expert": .128,
			"park": 0,
			"unrated": 0
		},
		"lifts": {
			"chair": 8,
			"gondola": 1,
			"surface": 0,
			"carpet": 2
		},
		"longestRun": 2949,
		"litRuns": 0,
		"lidar": null,
		"site": "https://www.whiteface.com/",
		"reportUrl": "https://www.whiteface.com/",
		"statusFeed": "none",
		"statusNote": "This hill doesn't share run status in a form we can read.",
		"season": {
			"open": "12-01",
			"close": "04-01"
		},
		"price": {
			"currency": "USD",
			"adult": 144,
			"youth": null,
			"child": 99,
			"senior": 114,
			"rentalSki": null,
			"rentalBoard": null,
			"lesson": null,
			"seasonPass": null,
			"note": "peak window; child is age 7-12",
			"season": "2026-27",
			"sources": ["https://www.onthesnow.com/new-york/whiteface-mountain-resort/lift-tickets"],
			"checked": "2026-12-27",
			"weekday": null
		},
		"passes": ["Mountain Collective"]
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
		"top": 1092,
		"base": 321,
		"vertical": 771,
		"runs": 113,
		"levels": {
			"easy": 11,
			"intermediate": 54,
			"advanced": 36,
			"expert": 11,
			"park": 0,
			"unrated": 1
		},
		"mix": {
			"easy": .125,
			"intermediate": .471,
			"advanced": .323,
			"expert": .079,
			"park": 0,
			"unrated": .001
		},
		"lifts": {
			"chair": 10,
			"gondola": 1,
			"surface": 1,
			"carpet": 2
		},
		"longestRun": 2030,
		"litRuns": 0,
		"lidar": null,
		"site": "https://goremountain.com",
		"reportUrl": "https://goremountain.com",
		"statusFeed": "none",
		"statusNote": "This hill doesn't share run status in a form we can read.",
		"season": {
			"open": "12-01",
			"close": "04-01"
		},
		"price": {
			"currency": "USD",
			"adult": 114,
			"youth": 93,
			"child": null,
			"senior": 93,
			"rentalSki": null,
			"rentalBoard": null,
			"lesson": 199,
			"seasonPass": null,
			"note": "weekend; weekday 101. Lesson = 1h private beginner package midweek. Season pass sources conflict (SKI3 699 vs OnTheSnow 1259)",
			"season": "2026-27",
			"sources": ["https://www.onthesnow.com/new-york/gore-mountain/lift-tickets", "https://goremountain.com/?p=365"],
			"checked": "2026-12-27",
			"weekday": 101
		},
		"passes": []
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
		"vertical": 289,
		"runs": 46,
		"levels": {
			"easy": 13,
			"intermediate": 21,
			"advanced": 9,
			"expert": 3,
			"park": 0,
			"unrated": 0
		},
		"mix": {
			"easy": .352,
			"intermediate": .437,
			"advanced": .211,
			"expert": 0,
			"park": 0,
			"unrated": 0
		},
		"lifts": {
			"chair": 8,
			"gondola": 0,
			"surface": 0,
			"carpet": 1
		},
		"longestRun": 1540,
		"litRuns": 15,
		"lidar": null,
		"site": "https://www.titusmountain.com/",
		"reportUrl": "https://www.titusmountain.com/conditions",
		"statusFeed": "none",
		"statusNote": "This hill doesn't share run status in a form we can read.",
		"season": {
			"open": "12-01",
			"close": "04-01"
		},
		"price": {
			"currency": "USD",
			"adult": 84,
			"youth": null,
			"child": 64,
			"senior": 74,
			"rentalSki": null,
			"rentalBoard": null,
			"lesson": null,
			"seasonPass": 549,
			"note": "weekend; weekday 49",
			"season": "2026-27",
			"sources": ["https://www.onthesnow.com/new-york/titus-mountain/lift-tickets"],
			"checked": "2026-12-27",
			"weekday": 49
		},
		"passes": ["Indy"]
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
		"vertical": 304,
		"runs": 25,
		"levels": {
			"easy": 8,
			"intermediate": 13,
			"advanced": 2,
			"expert": 2,
			"park": 0,
			"unrated": 0
		},
		"mix": {
			"easy": .326,
			"intermediate": .441,
			"advanced": .138,
			"expert": .096,
			"park": 0,
			"unrated": 0
		},
		"lifts": {
			"chair": 3,
			"gondola": 0,
			"surface": 0,
			"carpet": 3
		},
		"longestRun": 1105,
		"litRuns": 0,
		"lidar": null,
		"site": "https://westmountain.com/",
		"reportUrl": "https://westmountain.com/",
		"statusFeed": "none",
		"statusNote": "This hill doesn't share run status in a form we can read.",
		"season": {
			"open": "12-01",
			"close": "04-01"
		},
		"price": {
			"currency": "USD",
			"adult": 99,
			"youth": 79,
			"child": 69,
			"senior": 79,
			"rentalSki": null,
			"rentalBoard": null,
			"lesson": null,
			"seasonPass": 949,
			"note": "weekend; weekday 74",
			"season": "2026-27",
			"sources": ["https://www.onthesnow.com/new-york/west-mountain/lift-tickets"],
			"checked": "2026-12-27",
			"weekday": 74
		},
		"passes": ["Indy"]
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
		"vertical": 156,
		"runs": 19,
		"levels": {
			"easy": 5,
			"intermediate": 10,
			"advanced": 4,
			"expert": 0,
			"park": 0,
			"unrated": 0
		},
		"mix": {
			"easy": .413,
			"intermediate": .379,
			"advanced": .208,
			"expert": 0,
			"park": 0,
			"unrated": 0
		},
		"lifts": {
			"chair": 1,
			"gondola": 0,
			"surface": 4,
			"carpet": 0
		},
		"longestRun": 1003,
		"litRuns": 0,
		"lidar": null,
		"site": "https://mccauleyny.com/",
		"reportUrl": "https://mccauleyny.com/",
		"statusFeed": "none",
		"statusNote": "This hill doesn't share run status in a form we can read.",
		"season": {
			"open": "12-01",
			"close": "04-01"
		},
		"price": {
			"currency": "USD",
			"adult": 45,
			"youth": null,
			"child": 40,
			"senior": 40,
			"rentalSki": null,
			"rentalBoard": null,
			"lesson": null,
			"seasonPass": null,
			"note": "weekend; weekday 35",
			"season": "2026-27",
			"sources": ["https://www.onthesnow.com/new-york/mccauley-mountain-ski-center/lift-tickets"],
			"checked": "2026-12-27",
			"weekday": 35
		},
		"passes": []
	}
];
function createWeatherHandler(o = {}) {
	const resorts = o.resorts ?? resorts_default, now = o.now ?? Date.now;
	const dir = o.cacheDir !== void 0 ? o.cacheDir : process.env.VERCEL ? null : (0, node_path.join)(process.cwd(), ".cache");
	const mem = /* @__PURE__ */ new Map(), failed = /* @__PURE__ */ new Map(), busy = /* @__PURE__ */ new Map();
	const hillsOf = (n) => resorts.slice(n * 25, (n + 1) * 25), file = (n) => (0, node_path.join)(dir, `weather-${n}.json`);
	const same = (n, p) => {
		const h = hillsOf(n);
		return p.hills.length === h.length && h.every((r, i) => p.hills[i].id === r.id && p.hills[i].key === pointKey(r));
	};
	async function refresh(n) {
		if (!mem.has(n) && dir) try {
			const p = JSON.parse(await (0, node_fs_promises.readFile)(file(n), "utf8"));
			if (same(n, p)) mem.set(n, p);
		} catch {}
		const have = mem.get(n);
		if (have && now() - have.at < 36e5 || now() - (failed.get(n) ?? -1e400) < 3e5) return;
		try {
			const h = hillsOf(n), get = o.fetch ?? fetch, extra = get(buildUrl(h, true), { signal: AbortSignal.timeout(15e3) }).then((x) => x.ok ? x.json() : null).catch(() => null);
			const res = await get(buildUrl(h), { signal: AbortSignal.timeout(15e3) });
			if (!res.ok) throw new Error(`HTTP ${res.status}`);
			let pts = await res.json();
			if (!Array.isArray(pts) || pts.length !== h.length * 2 || !pts.every((p) => p?.hourly?.time?.length && Number.isFinite(p.utc_offset_seconds))) throw new Error("unexpected answer");
			pts = mergeExtra(pts, await extra);
			const part = {
				at: now(),
				hills: h.map((r, i) => ({
					id: r.id,
					key: pointKey(r),
					s: pts[2 * i],
					b: pts[2 * i + 1]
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
		const n = /^\d$/.test(part) ? Number(part) : -1;
		if (n < 0 || n * 25 >= resorts.length) return {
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
	res.setHeader("cache-control", r.code === 200 ? "public, max-age=300, s-maxage=1800, stale-while-revalidate=36000" : "no-store");
	res.end(JSON.stringify(r.body));
}
module.exports = handler;
