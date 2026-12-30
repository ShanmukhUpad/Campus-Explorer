"""The part of the world the model covers, shared by every data script. Change it here, then rerun the scripts in README order.

Coordinates are meters around the Main Quad: x = east, z = south (three.js convention). The center never moves, because
building ids, hand-made fronts and saved plans all count from it.
The rectangle holds these four corners: 40.11631 -88.24351, 40.08366 -88.24653, 40.11643 -88.21940, 40.09827 -88.21912
(First Street and the railway to Lincoln Avenue, University Avenue to Windsor Road).
"""
import math
from shapely.geometry import box

LAT, LON = 40.1074, -88.2272
KX = math.cos(math.radians(LAT)) * 111320.0
KY = 110540.0
X0, Z0, X1, Z1 = -1650.0, -1000.0, 700.0, 2630.0
AREA = box(X0, Z0, X1, Z1)
EDGE = 20.0  # photos and masks reach this far past the edge
PHOTO = {2019: 0.6, 2023: 0.3, 2025: 0.6}  # meters per pixel of each aerial photo
FX0, FZ0, FW, FH = X0 - EDGE, Z0 - EDGE, X1 - X0 + 2 * EDGE, Z1 - Z0 + 2 * EDGE  # photo frame: corner, width, height


def to_m(lon, lat, _=None): return (lon - LON) * KX, -(lat - LAT) * KY
def lonlat(x, z): return LON + x / KX, LAT - z / KY
def inside(x, z, gap=0): return (x > X0 + gap) & (x < X1 - gap) & (z > Z0 + gap) & (z < Z1 - gap)
def bbox(gap=0):  # west, south, east, north in degrees
    return (*lonlat(X0 - gap, Z1 + gap), *lonlat(X1 + gap, Z0 - gap))
