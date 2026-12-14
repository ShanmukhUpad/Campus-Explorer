"""The site: Tall Grass, Naperville, Illinois. One place for its shape and the meters projection.

The site is the 4-corner box given by the user (lat, lon). Everything is clipped to it.
Coordinates become meters around the box centre: x = east, z = south (three.js convention).
"""
import math
from shapely.geometry import Polygon

NAME = 'Tall Grass, Naperville, Illinois'
CORNERS = [  # (lat, lon), clockwise from top left
    (41.70942971959688, -88.22518503828843),  # top left
    (41.70973532802733, -88.2058759898227),   # top right
    (41.69529020264502, -88.20522389737175),  # bottom right
    (41.6949845365406, -88.22469185010294),   # bottom left
]
LAT = sum(c[0] for c in CORNERS) / 4
LON = sum(c[1] for c in CORNERS) / 4
KX = math.cos(math.radians(LAT)) * 111320.0
KY = 110540.0

def to_m(lon, lat, z=None):
    return ((lon - LON) * KX, -(lat - LAT) * KY)

OUTLINE = Polygon([to_m(lon, lat) for lat, lon in CORNERS])
RADIUS = max(math.hypot(*p) for p in OUTLINE.exterior.coords)  # centre to farthest corner
S, N = min(c[0] for c in CORNERS), max(c[0] for c in CORNERS)
W, E = min(c[1] for c in CORNERS), max(c[1] for c in CORNERS)

def outline_flat():
    """The box as a flat [x0, z0, x1, z1, ...] list for the app."""
    return [round(v, 1) for xy in OUTLINE.exterior.coords[:-1] for v in xy]
