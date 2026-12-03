# Colombo Coffee Map

[Explore the café map](https://nuuuwan.github.io/cmb_coffee/). Search by name, address or postcode. Select a logo to see the café’s address and links. A numbered logo opens a list of nearby cafés.

The map reads [the coffee directory](data/coffee.json) and uses the local [café icons](images/). Each café has a coordinate source. Building-level pins identify a mall, hotel or other shared venue.

The street map uses [Sri Lanka’s municipal GIS data](https://www.gisapps.nsdi.gov.lk/server/rest/services/SLNSDI/CMC/MapServer) and a coastal extract from [geoBoundaries 3.0, Sri Lanka](https://www.geoboundaries.org/data/geoBoundaries-3_0_0/LKA/ADM0/geoBoundaries-3_0_0-LKA-ADM0.geojson). GitHub Pages serves the root of the main branch. To preview locally, run `python3 -m http.server 8000` here and open [the local map](http://localhost:8000/).
