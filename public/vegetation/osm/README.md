# Vegetation exclusions

© [OpenStreetMap contributors](https://www.openstreetmap.org/copyright). The complete derived exclusion database in this directory, including the binary files and their accompanying JSON records, is available under the [Open Database License 1.0](https://opendatacommons.org/licenses/odbl/1-0/). These masks were produced for RidgeWings by selecting, projecting, buffering and rasterizing OSM features. They are independent of the ESA WorldCover layer.

Each JSON record specifies the source query, endpoint, snapshot time, origin, cell size and hashes. Each corresponding binary is a zlib stream. After decompression, cells occupy one bit each in row-major order, north to south, west to east, least significant bit first. A set bit indicates an exclusion. For a local coordinate in metres, add 1,500 to each of `floor(east / 2)` and `floor(south / 2)` to obtain the column and row. Each axis has 3,000 cells. Outside the grid there is no observation.
