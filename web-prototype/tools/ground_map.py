"""Reads the lawn map of bake_ground.py, for the scripts that need it."""
import gzip, struct
import numpy as np
from scipy import ndimage

def read(path):
    """The baked map again, as (0..1 array, function that looks up places x, z)."""
    raw = gzip.open(path).read(); nx, nz, x0, z0, cell = struct.unpack('<IIfff', raw[4:24]); G = np.frombuffer(raw[24:], 'u1').reshape(nz, nx) / 255
    return G, lambda x, z: ndimage.map_coordinates(G, [(z - z0) / cell - .5, (x - x0) / cell - .5], order=1, mode='nearest')
