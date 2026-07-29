# ADR-003: PostGIS & KML Geospatial Field Boundary Storage

## Status
Accepted

## Context
FarmOS requires storing, rendering, and performing spatial calculations (acreage, boundary overlap) on field polygons imported from Google Earth KML files.

## Decision
Use PostgreSQL PostGIS extension enabled on Supabase. Fields store polygon geometries as standard `geometry(Polygon, 4326)`. KML files are parsed into GeoJSON on upload and persisted as PostGIS geometries.

## Consequences
* **Positive:** Precise, industry-standard spatial queries and acreage calculation directly within PostgreSQL.
* **Positive:** Easy rendering on frontend map libraries (Leaflet, Mapbox, Google Maps).
