"""Builds every 3D model of Ride Around Surat with Blender's Python API.

Outputs
  public/models/surat.glb     all models, one root node per model
  blender/surat_assets.blend  the same scene, laid out for editing
  blender/preview.png         contact sheet (pass --preview)

Run with `npm run models`, or inside Blender:
  blender --background --python blender/build_assets.py -- --preview

Conventions: Z up, models face -Y (that becomes +Z in three.js). Colours are
vertex colours; faces flagged `glow` light up at night in the game.
"""
import math
import os
import sys

import bpy
from mathutils import Euler, Vector

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))


def rgb(h):
    """sRGB hex -> linear RGBA."""
    def lin(c):
        c /= 255
        return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4
    return (lin(h >> 16 & 255), lin(h >> 8 & 255), lin(h & 255), 1.0)


WHITE, CREAM, GREY, DARK, BLACK = 0xF5F2EA, 0xF1DFB8, 0x9A9A9E, 0x3B3B44, 0x17171C
RED, ORANGE, YELLOW, GREEN, BLUE, TEAL = 0xC9372C, 0xE8792B, 0xF4BE2C, 0x2E8B57, 0x2763B8, 0x1F9E9A
PINK, MAROON, BRICK, SAND, WOOD, GLASS = 0xD94C82, 0x7A2E3A, 0xB5613F, 0xD9B77C, 0x7A4E2D, 0x6FB7D6
LIT, SKIN = 0xFFD98A, 0xC98B62


class Part:
    """Accumulates primitives and turns them into one mesh object."""

    def __init__(self):
        self.verts, self.faces, self.cols, self.glow = [], [], [], []

    def add(self, verts, faces, color, glow=False):
        n = len(self.verts)
        self.verts += [tuple(v) for v in verts]
        for f in faces:
            self.faces.append([i + n for i in f])
            self.cols.append(rgb(color))
            self.glow.append(glow)

    def box(self, x, y, z, sx, sy, sz, color, rot=(0, 0, 0), glow=False, taper=1.0):
        """Box centred at (x, y, z). `taper` scales the top face."""
        r = Euler(rot).to_matrix()
        vs = []
        for dz in (-.5, .5):
            t = taper if dz > 0 else 1.0
            for dx, dy in ((-.5, -.5), (.5, -.5), (.5, .5), (-.5, .5)):
                vs.append(r @ Vector((dx * sx * t, dy * sy * t, dz * sz)) + Vector((x, y, z)))
        fs = [(0, 3, 2, 1), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)]
        self.add(vs, fs, color, glow)

    def cyl(self, x, y, z, r, h, color, axis="z", n=12, r2=None, glow=False):
        """Cylinder or cone centred at (x, y, z) along an axis."""
        r2 = r if r2 is None else r2
        vs = []
        for k, rad in ((-.5, r), (.5, r2)):
            for i in range(n):
                a = 2 * math.pi * i / n
                c, s = math.cos(a) * rad, math.sin(a) * rad
                p = {"z": (c, s, k * h), "x": (k * h, c, s), "y": (s, k * h, c)}[axis]
                vs.append((p[0] + x, p[1] + y, p[2] + z))
        fs = [(i, (i + 1) % n, (i + 1) % n + n, i + n) for i in range(n)]
        fs.append(tuple(range(n - 1, -1, -1)))
        if r2 > 0:
            fs.append(tuple(range(n, 2 * n)))
        self.add(vs, fs, color, glow)

    def rod(self, a, b, r, color, n=6):
        a, b = Vector(a), Vector(b)
        d = b - a
        side = d.orthogonal().normalized()
        up = d.normalized().cross(side)
        vs = [p + (side * math.cos(2 * math.pi * i / n) + up * math.sin(2 * math.pi * i / n)) * r
              for p in (a, b) for i in range(n)]
        fs = [(i, (i + 1) % n, (i + 1) % n + n, i + n) for i in range(n)]
        self.add(vs, fs, color)

    def ball(self, x, y, z, rx, ry, rz, color, n=10, m=6, half=False, glow=False):
        lo = 0 if half else -math.pi / 2
        vs = []
        for j in range(m + 1):
            b = lo + (math.pi / 2 - lo) * j / m
            for i in range(n):
                a = 2 * math.pi * i / n
                vs.append((x + rx * math.cos(b) * math.cos(a), y + ry * math.cos(b) * math.sin(a), z + rz * math.sin(b)))
        fs = [(j * n + i, j * n + (i + 1) % n, (j + 1) * n + (i + 1) % n, (j + 1) * n + i)
              for j in range(m) for i in range(n)]
        self.add(vs, fs, color, glow)

    def gable(self, x, y, z, sx, sy, h, color):
        """Pitched roof, ridge along x, base at z."""
        a, b = sx / 2, sy / 2
        vs = [(x - a, y - b, z), (x + a, y - b, z), (x + a, y + b, z), (x - a, y + b, z),
              (x - a, y, z + h), (x + a, y, z + h)]
        self.add(vs, [(0, 1, 5, 4), (2, 3, 4, 5), (1, 2, 5), (3, 0, 4)], color)

    def windows(self, w, d, z0, floors, fh, cols, color=GLASS, lit_every=3, sides=("f", "b", "l", "r")):
        """Rows of windows on the faces of a w x d block; every n-th one glows."""
        k = 0
        for f in range(floors):
            z = z0 + f * fh
            for side in sides:
                span = w if side in "fb" else d
                count = cols if side in "fb" else max(1, round(cols * d / w))
                for i in range(count):
                    u = -span / 2 + (i + .5) * span / count
                    sw, sh = span / count * .55, fh * .55
                    k += 1
                    glow = k % lit_every == 0
                    c = LIT if glow else color
                    if side in "fb":
                        y = (-d / 2 - .06) if side == "f" else (d / 2 + .06)
                        self.box(u, y, z, sw, .12, sh, c, glow=glow)
                    else:
                        x = (-w / 2 - .06) if side == "l" else (w / 2 + .06)
                        self.box(x, u, z, .12, sw, sh, c, glow=glow)


def material(name, glow):
    m = bpy.data.materials.get(name)
    if m:
        return m
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nodes = m.node_tree.nodes
    bsdf = nodes["Principled BSDF"]
    attr = nodes.new("ShaderNodeVertexColor")
    attr.layer_name = "Col"
    m.node_tree.links.new(attr.outputs["Color"], bsdf.inputs["Base Color"])
    bsdf.inputs["Roughness"].default_value = .75
    if glow:
        m.node_tree.links.new(attr.outputs["Color"], bsdf.inputs["Emission Color"])
        bsdf.inputs["Emission Strength"].default_value = .15
    return m


def mesh_object(name, part, parent=None, location=(0, 0, 0)):
    me = bpy.data.meshes.new(name)
    origin = Vector(location)
    me.from_pydata([Vector(v) - origin for v in part.verts], [], part.faces)
    me.materials.append(material("body", False))
    me.materials.append(material("glow", True))
    col = me.color_attributes.new("Col", "FLOAT_COLOR", "CORNER")
    li = 0
    for poly, c, g in zip(me.polygons, part.cols, part.glow):
        poly.material_index = 1 if g else 0
        for _ in range(poly.loop_total):
            col.data[li].color = c
            li += 1
    ob = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(ob)
    ob.location = origin
    if parent:
        ob.parent = parent
    return ob


MODELS = {}


def model(fn):
    MODELS[fn.__name__] = fn
    return fn


def wheel(root, name, x, y, r, w, hub=GREY):
    p = Part()
    p.cyl(x, y, r, r, w, BLACK, "x", 14)
    p.cyl(x, y, r, r * .55, w + .04, hub, "x", 10)
    p.box(x, y, r, w + .08, r * .18, r * 1.0, DARK)
    mesh_object(f"{root.name}_wheel_{name}", p, root, (x, y, r))


# ---------------------------------------------------------------- vehicles
@model
def scooter(root):
    p = Part()
    p.box(0, .25, .55, .42, .9, .38, TEAL, taper=.8)
    p.box(0, -.1, .32, .42, .75, .12, DARK)
    p.box(0, .3, .8, .34, .75, .14, BLACK)
    p.box(0, -.58, .68, .4, .16, .72, TEAL, rot=(-.22, 0, 0), taper=.75)
    p.rod((0, -.68, .35), (0, -.52, 1.12), .045, GREY)
    p.rod((-.34, -.5, 1.12), (.34, -.5, 1.12), .035, BLACK)
    p.ball(0, -.6, 1.05, .12, .1, .1, LIT, glow=True)
    p.box(0, .73, .62, .2, .05, .1, RED, glow=True)
    mesh_object("scooter_body", p, root)
    wheel(root, "f", 0, -.68, .24, .12)
    wheel(root, "b", 0, .55, .24, .14)


@model
def bicycle(root):
    p = Part()
    a, b, s, h, c = (0, .52, .34), (0, -.56, .34), (0, .18, .86), (0, -.38, .9), (0, .02, .34)
    for u, v in ((a, s), (a, c), (c, s), (c, h), (s, h), (h, b)):
        p.rod(u, v, .028, RED)
    p.box(0, .2, .93, .16, .34, .07, BLACK)
    p.rod(h, (0, -.36, 1.08), .025, GREY)
    p.rod((-.3, -.34, 1.08), (.3, -.34, 1.08), .022, BLACK)
    p.box(0, -.56, .86, .34, .26, .2, WOOD)
    mesh_object("bicycle_body", p, root)
    wheel(root, "f", 0, -.56, .34, .05)
    wheel(root, "b", 0, .52, .34, .05)


@model
def auto(root):
    p = Part()
    p.box(0, .25, .62, 1.36, 1.7, .5, GREEN)
    p.box(0, -.9, .72, .9, .66, .74, GREEN, taper=.72)
    p.box(0, .28, 1.86, 1.42, 1.9, .16, YELLOW, taper=.86)
    p.box(0, -.78, 1.72, 1.0, .5, .14, YELLOW, rot=(.2, 0, 0))
    p.box(0, 1.06, 1.35, 1.38, .14, 1.0, YELLOW)
    for x in (-.64, .64):
        p.rod((x * .7, -1.0, 1.05), (x * .72, -.72, 1.75), .035, BLACK)
        p.rod((x, -.35, .85), (x, -.35, 1.8), .035, BLACK)
    p.box(0, -.93, 1.36, .84, .04, .5, GLASS, rot=(-.3, 0, 0))
    p.box(0, .6, .98, 1.2, .5, .2, MAROON)
    p.box(0, .86, 1.3, 1.2, .14, .56, MAROON)
    p.ball(0, -1.24, .9, .12, .08, .1, LIT, glow=True)
    for x in (-.55, .55):
        p.box(x, 1.11, .72, .16, .04, .14, RED, glow=True)
    mesh_object("auto_body", p, root)
    wheel(root, "f", 0, -1.02, .27, .14)
    wheel(root, "l", -.66, .7, .29, .2)
    wheel(root, "r", .66, .7, .29, .2)


@model
def car(root):
    p = Part()
    p.box(0, 0, .65, 1.7, 3.7, .6, RED, taper=.95)
    p.box(0, .25, 1.22, 1.6, 2.0, .58, RED, taper=.72)
    p.box(0, .25, 1.22, 1.63, 1.45, .4, GLASS, taper=.82)
    p.box(0, -.64, 1.22, 1.35, .08, .56, GLASS, rot=(-.72, 0, 0))
    p.box(0, 1.14, 1.22, 1.35, .08, .56, GLASS, rot=(.72, 0, 0))
    for x in (-.55, .55):
        p.box(x, -1.86, .72, .34, .06, .18, LIT, glow=True)
        p.box(x, 1.86, .74, .32, .06, .16, RED, glow=True)
    mesh_object("car_body", p, root)
    for n, x, y in (("fl", -.8, -1.2), ("fr", .8, -1.2), ("bl", -.8, 1.2), ("br", .8, 1.2)):
        wheel(root, n, x, y, .36, .24)


@model
def bus(root):
    p = Part()
    p.box(0, 0, 1.25, 2.5, 9.0, 1.3, BLUE)
    p.box(0, 0, 2.45, 2.48, 9.0, 1.1, WHITE)
    p.box(0, 0, 3.08, 2.3, 8.7, .18, WHITE)
    p.box(0, 0, 1.95, 2.54, 9.02, .14, ORANGE)
    for i in range(7):
        for x in (-1.26, 1.26):
            p.box(x, -3.0 + i * 1.08, 2.45, .06, .9, .78, LIT if i % 3 == 0 else GLASS, glow=i % 3 == 0)
    p.box(0, -4.52, 2.3, 2.2, .06, 1.25, GLASS)
    p.box(0, -4.54, 3.02, 1.5, .08, .26, ORANGE, glow=True)
    p.box(1.27, -3.9, 1.5, .06, .9, 2.0, DARK)
    for x in (-.85, .85):
        p.box(x, -4.53, .95, .42, .06, .2, LIT, glow=True)
        p.box(x, 4.53, .95, .3, .06, .3, RED, glow=True)
    mesh_object("bus_body", p, root)
    for n, x, y in (("fl", -1.15, -3.0), ("fr", 1.15, -3.0), ("bl", -1.15, 3.0), ("br", 1.15, 3.0)):
        wheel(root, n, x, y, .55, .34)


@model
def loco(root):
    p = Part()
    p.box(0, 0, 1.15, 2.7, 11, .5, DARK)
    p.box(0, .2, 2.55, 2.9, 10.4, 2.3, RED)
    p.box(0, .2, 2.15, 2.94, 10.42, .42, CREAM)
    p.box(0, .2, 3.85, 2.5, 9.8, .3, GREY, taper=.85)
    for y in (-5.02, 5.42):
        p.box(0, y, 3.05, 2.4, .08, .8, GLASS)
    for x in (-.8, .8):
        p.ball(x, -5.05, 2.1, .2, .1, .2, LIT, glow=True)
        p.cyl(x, -5.8, 1.1, .16, .6, BLACK, "y")
    for i in range(6):
        for x in (-1.47, 1.47):
            p.box(x, -3 + i * 1.25, 2.95, .05, .8, .6, DARK)
    p.rod((0, 1, 4), (0, 2, 4.7), .05, BLACK)
    p.rod((0, 2, 4.7), (0, 1.2, 5.3), .05, BLACK)
    for y in (-3.8, -2.4, 2.4, 3.8):
        for x in (-.82, .82):
            p.cyl(x, y, .55, .55, .18, BLACK, "x", 14)
    mesh_object("loco_body", p, root)


@model
def coach(root):
    p = Part()
    p.box(0, 0, 1.15, 2.6, 13, .45, DARK)
    p.box(0, 0, 2.5, 2.9, 13, 2.25, BLUE)
    p.box(0, 0, 2.75, 2.94, 13.02, .95, CREAM)
    p.cyl(0, 0, 3.55, 1.0, 12.8, GREY, "y", 10)
    for i in range(10):
        for x in (-1.49, 1.49):
            g = i % 3 != 1
            p.box(x, -4.9 + i * 1.09, 2.75, .05, .75, .66, LIT if g else GLASS, glow=g)
    for y in (-5.95, 5.95):
        for x in (-1.49, 1.49):
            p.box(x, y, 2.3, .05, .8, 1.9, DARK)
    for y in (-5, -3.7, 3.7, 5):
        for x in (-.82, .82):
            p.cyl(x, y, .5, .5, .18, BLACK, "x", 12)
    mesh_object("coach_body", p, root)


@model
def plane(root):
    p = Part()
    p.cyl(0, 0, 3.4, 1.7, 19, WHITE, "y", 18)
    p.cyl(0, -11, 3.4, .45, 3, WHITE, "y", 18, r2=1.7)
    p.cyl(0, 12, 3.75, 1.7, 5, WHITE, "y", 18, r2=.4)
    p.box(0, -10.4, 4.3, 1.7, 1.0, .55, DARK, rot=(.45, 0, 0))
    for x in (-1.68, 1.68):
        for i in range(17):
            p.box(x, -8 + i * .95, 3.8, .1, .42, .5, LIT, glow=True)
        p.box(x * .99, 0, 3.05, .1, 17, .3, ORANGE)
    for s in (-1, 1):
        p.box(s * 6.6, 1.6, 2.8, 11.5, 2.9, .28, GREY, rot=(0, -s * .07, s * .28))
        p.box(s * 12.1, 3.35, 3.7, .2, 1.4, 1.5, ORANGE)
        p.cyl(s * 4.6, -.2, 1.85, .85, 3.0, BLUE, "y", 14)
        p.cyl(s * 4.6, -1.75, 1.85, .66, .2, DARK, "y", 14)
        p.box(s * 2.8, 12.2, 4.0, 4.6, 1.5, .2, GREY, rot=(0, 0, s * .3))
    p.box(0, 12.1, 6.7, .26, 2.9, 4.4, BLUE, rot=(-.32, 0, 0), taper=.6)
    p.box(0, 12.5, 7.6, .3, 1.4, .8, ORANGE, rot=(-.32, 0, 0))
    for x, y in ((0, -8.5), (-2.3, 1.5), (2.3, 1.5)):
        p.rod((x, y, .5), (x, y, 2.4), .14, GREY)
        for dx in (-.25, .25):
            p.cyl(x + dx, y, .5, .5, .28, BLACK, "x")
    mesh_object("plane_body", p, root)


@model
def boat(root):
    p = Part()
    p.box(0, 0, .35, 2.4, 6, .7, BLUE, taper=1.15)
    p.box(0, -3.6, .45, 1.4, 1.4, .5, BLUE, taper=1.3)
    for x in (-1.1, 1.1):
        for y in (-1.8, 1.8):
            p.rod((x, y, .7), (x, y, 2.3), .05, WHITE)
    p.box(0, 0, 2.35, 2.6, 4.2, .12, RED)
    mesh_object("boat_body", p, root)


# ---------------------------------------------------------------- people
def loft(part, rings, color, cx=0.0, n=12):
    """Smooth tube through elliptical rings of (z, radius x, radius y[, shift y])."""
    vs = []
    for z, rx, ry, *dy in rings:
        off = dy[0] if dy else 0
        for i in range(n):
            a = 2 * math.pi * i / n
            vs.append((cx + rx * math.cos(a), off + ry * math.sin(a), z))
    fs = [(j * n + i, j * n + (i + 1) % n, (j + 1) * n + (i + 1) % n, (j + 1) * n + i)
          for j in range(len(rings) - 1) for i in range(n)]
    fs.append(tuple(range(n - 1, -1, -1)))
    fs.append(tuple(range((len(rings) - 1) * n, len(rings) * n)))
    # rings may be listed top-down; keep the faces pointing outwards
    if rings[-1][0] < rings[0][0]:
        fs = [tuple(reversed(f)) for f in fs]
    part.add(vs, fs, color)


def skin_object(name, part, parent, pivot, parent_pivot=(0, 0, 0)):
    ob = mesh_object(name, part, parent, pivot)
    ob.location = Vector(pivot) - Vector(parent_pivot)
    for poly in ob.data.polygons:
        poly.use_smooth = True
    return ob


def person_model(root, shirt, pant, turban=None, saree=False, hair=BLACK):
    """About 1.8 m tall, facing -Y, with hips, knees, shoulders and elbows."""
    n = root.name
    p = Part()
    loft(p, [(.86, .15, .10), (.94, .162, .112), (1.06, .138, .095), (1.18, .150, .105),
             (1.33, .185, .122), (1.43, .200, .108), (1.49, .150, .085), (1.52, .062, .060)], shirt)
    if not saree:
        loft(p, [(.83, .12, .085), (.90, .167, .116), (.99, .152, .106)], pant)
        p.box(0, 0, .995, .30, .215, .035, DARK)
    loft(p, [(1.49, .060, .058), (1.60, .050, .052)], SKIN)
    # head: jaw, cheeks, crown
    loft(p, [(1.575, .040, .045, -.028), (1.605, .072, .078, -.012), (1.66, .094, .104), (1.72, .100, .112),
             (1.775, .086, .098), (1.805, .050, .058)], SKIN)
    loft(p, [(1.715, .104, .100, .026), (1.765, .100, .112, .006), (1.805, .078, .090), (1.828, .034, .040)], hair)
    loft(p, [(1.62, .070, .040, .066), (1.72, .100, .060, .050)], hair)
    for x in (-1, 1):
        p.ball(x * .036, -.103, 1.702, .016, .008, .009, WHITE, 8, 4)
        p.ball(x * .036, -.110, 1.702, .007, .004, .007, BLACK, 8, 4)
        p.box(x * .037, -.108, 1.726, .040, .012, .010, hair)
        p.ball(x * .101, .004, 1.69, .015, .022, .030, SKIN, 8, 4)
    p.box(0, -.116, 1.672, .024, .030, .046, SKIN, taper=.55)
    p.box(0, -.102, 1.634, .048, .012, .013, 0x8E4A42)
    if turban:
        loft(p, [(1.755, .112, .122), (1.80, .130, .140), (1.85, .102, .110), (1.885, .046, .050)], turban)
    if saree:
        loft(p, [(.08, .235, .215), (.45, .200, .180), (.88, .175, .128), (1.02, .146, .104)], pant)
        p.box(.015, -.118, 1.27, .13, .03, .52, pant, rot=(0, .62, 0))
        p.ball(0, .085, 1.66, .085, .080, .085, hair)
    skin_object(f"{n}_torso", p, root, (0, 0, 0))
    for s, tag in ((-1, "L"), (1, "R")):
        hip, knee = (s * .092, 0, .90), (s * .092, 0, .49)
        thigh = Part()
        loft(thigh, [(.92, .085, .092), (.72, .072, .078), (.49, .055, .060)], pant, hip[0], 10)
        leg = skin_object(f"{n}_leg{tag}", thigh, root, hip)
        shin = Part()
        loft(shin, [(.51, .056, .062), (.34, .054, .062, .008), (.09, .038, .042)], pant, knee[0], 10)
        shin.ball(knee[0], -.045, .055, .058, .135, .055, DARK, 10, 5)
        shin.box(knee[0], -.040, .012, .105, .250, .024, 0x0C0C10)
        skin_object(f"{n}_knee{tag}", shin, leg, knee, hip)

        shoulder, elbow = (s * .222, 0, 1.43), (s * .252, 0, 1.13)
        upper = Part()
        upper.ball(s * .205, 0, 1.415, .068, .072, .068, shirt, 10, 6)
        loft(upper, [(1.43, .056, .060), (1.13, .042, .045)], shirt, s * .235, 10)
        arm = skin_object(f"{n}_arm{tag}", upper, root, shoulder)
        fore = Part()
        loft(fore, [(1.15, .043, .046), (1.02, .040, .040), (.87, .026, .028)], SKIN, elbow[0], 10)
        fore.ball(elbow[0], -.004, .815, .030, .040, .062, SKIN, 8, 5)
        fore.box(elbow[0] - s * .020, -.030, .83, .022, .022, .055, SKIN)
        skin_object(f"{n}_elbow{tag}", fore, arm, elbow, shoulder)


@model
def rider(root):
    person_model(root, ORANGE, 0x2C4A7C)


@model
def man(root):
    person_model(root, WHITE, DARK, turban=RED)


@model
def woman(root):
    person_model(root, MAROON, PINK, saree=True)


@model
def vendor(root):
    person_model(root, TEAL, CREAM)


# ---------------------------------------------------------------- city blocks
def house(root, wall, roof, floors, w=9, d=8, shop=None):
    p = Part()
    h = floors * 3.2
    p.box(0, 0, h / 2, w, d, h, wall)
    p.windows(w, d, 1.9 if not shop else 5.0, floors if not shop else floors - 1, 3.2, 3, DARK, 4)
    if shop:
        p.box(0, -d / 2 - .1, 1.3, w * .8, .2, 2.4, LIT, glow=True)
        p.box(0, -d / 2 - .8, 2.85, w * .95, 1.6, .16, shop, rot=(.25, 0, 0))
        p.box(0, -d / 2 - .2, 3.55, w * .8, .2, .8, YELLOW)
    else:
        p.box(1.8, -d / 2 - .08, 1.15, 1.3, .14, 2.3, WOOD)
    for f in range(1, floors):
        p.box(0, -d / 2 - .45, f * 3.2 + .1, w * .92, .9, .18, WHITE)
        p.box(0, -d / 2 - .88, f * 3.2 + .6, w * .92, .08, .9, roof)
    if roof in (BRICK, MAROON):
        p.gable(0, 0, h, w + .5, d + .5, 2.0, roof)
    else:
        p.box(0, 0, h + .35, w + .2, d + .2, .7, roof)
        p.cyl(-w / 4, d / 5, h + 1.45, .85, 1.5, BLACK, "z", 10)
    mesh_object(f"{root.name}_body", p, root)


@model
def house_blue(root):
    house(root, 0x8FB8C9, BRICK, 2)


@model
def house_cream(root):
    house(root, CREAM, TEAL, 3)


@model
def house_pink(root):
    house(root, 0xE7A39A, MAROON, 3, w=8)


@model
def shop_red(root):
    house(root, SAND, GREY, 2, shop=RED)


@model
def shop_green(root):
    house(root, 0xD8D4C8, GREY, 3, shop=GREEN)


@model
def apartment(root):
    p = Part()
    w, d, floors = 14, 11, 8
    h = floors * 3.1
    p.box(0, 0, h / 2, w, d, h, 0xE9E2D4)
    p.windows(w, d, 2.0, floors, 3.1, 4, GLASS, 4)
    for x in (-w / 2 + .5, 0, w / 2 - .5):
        p.box(x, 0, h / 2, .8, d + .5, h, BRICK)
    p.box(0, 0, h + .9, 5, 4, 1.8, GREY)
    mesh_object("apartment_body", p, root)


@model
def office(root):
    p = Part()
    w, d, h = 13, 13, 34
    p.box(0, 0, h / 2, w, d, h, 0x4E7F9E)
    p.windows(w, d, 2.0, 10, 3.3, 5, GLASS, 5)
    for i in range(11):
        p.box(0, 0, i * 3.3 + .4, w + .3, d + .3, .22, WHITE)
    p.box(0, 0, h + 1, 7, 7, 2, DARK)
    mesh_object("office_body", p, root)


# ---------------------------------------------------------------- street props
@model
def neem(root):
    p = Part()
    p.cyl(0, 0, 1.6, .28, 3.2, WOOD, "z", 8, r2=.16)
    for x, y, z, r, c in ((0, 0, 4.4, 2.2, 0x3F8F46), (1.3, .5, 3.7, 1.3, 0x4FA04A), (-1.2, -.6, 3.9, 1.5, 0x367F40),
                          (.1, -.4, 5.6, 1.4, 0x56A84C)):
        p.ball(x, y, z, r, r, r * .75, c, 8, 5)
    mesh_object("neem_body", p, root)


@model
def palm(root):
    p = Part()
    for i in range(6):
        p.cyl(i * i * .03, 0, .55 + i * 1.05, .22 - i * .012, 1.1, WOOD if i % 2 else 0x8D6039, "z", 8)
    top = Vector((.9, 0, 6.5))
    for k in range(7):
        a = k * 2 * math.pi / 7
        mid = top + Vector((math.cos(a) * 1.5, math.sin(a) * 1.5, .25))
        end = top + Vector((math.cos(a) * 3.0, math.sin(a) * 3.0, -.8))
        s = Vector((-math.sin(a), math.cos(a), 0)) * .45
        leaf = [top, mid + s, end, mid - s]
        p.add(leaf, [(0, 1, 2, 3)], 0x3E9A4E)
        p.add([v - Vector((0, 0, .04)) for v in leaf], [(3, 2, 1, 0)], 0x2F7F42)
    p.ball(.9, 0, 6.3, .3, .3, .3, WOOD)
    mesh_object("palm_body", p, root)


@model
def lamp(root):
    p = Part()
    p.cyl(0, 0, 3, .09, 6, DARK, "z", 6)
    p.rod((0, 0, 5.9), (0, -1.2, 6.2), .06, DARK)
    p.box(0, -1.3, 6.14, .34, .6, .16, DARK)
    p.box(0, -1.3, 6.03, .28, .5, .07, LIT, glow=True)
    mesh_object("lamp_body", p, root)


@model
def stall(root):
    p = Part()
    p.box(0, 0, .5, 2.6, 1.2, 1.0, TEAL)
    p.box(0, -.62, .6, 2.4, .06, .5, YELLOW)
    for x in (-1.25, 1.25):
        for y in (-.55, .55):
            p.rod((x, y, 1), (x, y, 2.5), .05, WOOD)
    for i in range(6):
        p.box(-1.25 + i * .5, 0, 2.62, .5, 1.7, .14, RED if i % 2 else WHITE, rot=(.12, 0, 0))
    for x in (-.8, -.3):
        p.cyl(x, 0, 1.18, .2, .36, GREY, "z", 10)
    for x, c in ((.35, YELLOW), (.7, ORANGE), (1.0, GREEN)):
        p.ball(x, 0, 1.05, .19, .19, .14, c, half=True)
    p.ball(0, -.3, 2.3, .14, .14, .14, LIT, glow=True)
    mesh_object("stall_body", p, root)


@model
def bench(root):
    p = Part()
    p.box(0, 0, .45, 2.0, .55, .1, WOOD)
    p.box(0, .3, .85, 2.0, .1, .45, WOOD)
    for x in (-.85, .85):
        p.box(x, 0, .22, .12, .5, .44, DARK)
    mesh_object("bench_body", p, root)


@model
def umbrella(root):
    p = Part()
    p.cyl(0, 0, 1.1, .05, 2.2, GREY, "z", 6)
    p.cyl(0, 0, 2.35, 1.5, .6, PINK, "z", 8, r2=0.02)
    p.box(0, 0, .45, 1.0, 1.0, .08, WHITE)
    mesh_object("umbrella_body", p, root)


# ---------------------------------------------------------------- landmarks
def crenels(p, w, d, z, color, step=1.6):
    for i in range(int(w / step) + 1):
        for y in (-d / 2, d / 2):
            p.box(-w / 2 + i * step, y, z, step * .55, .5, .8, color)
    for i in range(1, int(d / step)):
        for x in (-w / 2, w / 2):
            p.box(x, -d / 2 + i * step, z, .5, step * .55, .8, color)


@model
def castle(root):
    """Old Surat Castle on the Tapi: square fort, four round bastions."""
    p = Part()
    stone, trim = 0xB98A5E, 0xD8B98A
    w, d, h = 34, 30, 9
    p.box(0, 0, h / 2, w, d, h, stone)
    crenels(p, w, d, h + .4, trim)
    for x in (-w / 2, w / 2):
        for y in (-d / 2, d / 2):
            p.cyl(x, y, 6, 5.4, 12, stone, "z", 16, r2=4.8)
            p.cyl(x, y, 12.2, 5.3, .5, trim, "z", 16)
            for k in range(10):
                a = k * math.pi / 5
                p.box(x + 4.8 * math.cos(a), y + 4.8 * math.sin(a), 13, 1.3, .7, 1.2, trim, rot=(0, 0, a + math.pi / 2))
    p.box(0, -d / 2 - .6, 3.6, 6.4, 1.4, 7.2, trim)
    p.box(0, -d / 2 - 1.35, 2.3, 3.4, .2, 4.6, 0x3A241A)
    p.cyl(0, -d / 2 - 1.35, 4.6, 1.7, .2, 0x3A241A, "y", 16)
    for x in (-11, -6, 6, 11):
        p.box(x, -d / 2 - .1, 5.5, 1.4, .2, 2.2, 0x3A241A)
    p.box(0, 3, h + 3, 14, 10, 6, CREAM)
    p.windows(14, 10, h + 2.5, 1, 3.4, 5, DARK, 3, sides=("f", "b"))
    p.gable(0, 3, h + 6, 15, 11, 3, BRICK)
    p.rod((0, -d / 2, h), (0, -d / 2, h + 9), .1, GREY)
    for i, c in enumerate((ORANGE, WHITE, GREEN)):
        p.box(1.4, -d / 2, h + 8.7 - i * .55, 2.6, .08, .55, c)
    mesh_object("castle_body", p, root)


@model
def clocktower(root):
    p = Part()
    p.box(0, 0, 1, 9, 9, 2, GREY)
    p.box(0, 0, 8, 6, 6, 12, 0xC9674A)
    for z in (2.2, 8, 14.2):
        p.box(0, 0, z, 6.8, 6.8, .5, CREAM)
    p.windows(6, 6, 5.0, 2, 5.5, 2, DARK, 99)
    p.box(0, 0, 17, 5.2, 5.2, 5, CREAM)
    for axis, x, y in (("y", 0, -2.65), ("y", 0, 2.65), ("x", -2.65, 0), ("x", 2.65, 0)):
        p.cyl(x, y, 17.2, 1.9, .14, DARK, axis, 20)
        p.cyl(x * 1.02, y * 1.02, 17.2, 1.65, .16, LIT, axis, 20, glow=True)
        fx, fy = x * 1.07, y * 1.07
        p.box(fx, fy, 17.75, .14 if y else .06, .06 if y else .14, 1.1, BLACK)
        p.box(fx + (.4 if y else 0), fy + (.4 if x else 0), 17.2, .8 if y else .06, .8 if x else .06, .14, BLACK)
    p.box(0, 0, 19.8, 6.2, 6.2, .6, 0xC9674A)
    p.ball(0, 0, 20.1, 2.6, 2.6, 2.9, TEAL, 12, 6, half=True)
    p.cyl(0, 0, 23.8, .2, 2, YELLOW, "z", 8, r2=0)
    mesh_object("clocktower_body", p, root)


@model
def station(root):
    """Surat railway station frontage."""
    p = Part()
    p.box(0, 0, 4.5, 46, 10, 9, CREAM)
    p.windows(46, 10, 6.6, 1, 3, 15, DARK, 3, sides=("f", "b"))
    for i in range(12):
        x = -22 + i * 4
        p.cyl(x, -6.6, 2.4, .32, 4.8, WHITE, "z", 10)
    p.box(0, -5.9, 5.0, 46.6, 2.2, .5, MAROON)
    for y in (-5.05, 5.05):
        for i in range(10):
            p.box(-20.25 + i * 4.5, y, 1.9, 2.4, .1, 3.4, DARK)
    p.box(0, -.5, 11, 13, 10, 4, MAROON)
    p.box(0, -5.6, 11, 11, .2, 2.2, YELLOW, glow=True)
    p.gable(0, -.5, 13, 14, 11, 2.6, BRICK)
    for x in (-21, 21):
        p.box(x, 0, 10.2, 4, 10.4, 2.4, MAROON)
        p.ball(x, 0, 11.4, 2.2, 2.2, 2.4, CREAM, half=True)
    mesh_object("station_body", p, root)


@model
def platform(root):
    p = Part()
    p.box(0, 0, .45, 6, 90, .9, GREY)
    p.box(-2.95, 0, .93, .3, 90, .06, YELLOW)
    for i in range(10):
        y = -40.5 + i * 9
        p.rod((1.2, y, .9), (1.2, y, 4.4), .14, DARK)
        p.box(.2, y, 4.5, 5.4, 9.05, .18, TEAL, rot=(0, -.08, 0))
        p.box(1.0, y, 3.8, .2, 1.8, .5, YELLOW, glow=True)
    for y in (-24, -6, 12, 30):
        p.box(2.0, y, 1.35, .6, 2.0, .1, WOOD)
        p.box(2.35, y, 1.75, .1, 2.0, .5, WOOD)
    mesh_object("platform_body", p, root)


@model
def terminal(root):
    """Surat International Airport."""
    p = Part()
    p.box(0, 2, 4, 48, 14, 8, WHITE)
    p.box(0, -5.2, 3.6, 46, .3, 6.4, GLASS)
    for i in range(17):
        p.box(-22.4 + i * 2.8, -5.4, 3.6, .2, .2, 6.4, WHITE)
    for i in range(12):
        x = -22 + i * 4
        p.box(x + 2, -5.45, 2.0, 1.8, .06, 3.0, LIT, glow=True) if i % 2 == 0 else None
        p.box(x + 2, -1, 9.0 + .9 * math.sin(i * .9), 4.3, 22, .7, 0xD5DDE2, rot=(0, -.19 * math.cos(i * .9), 0))
    for i in range(7):
        p.rod((-21 + i * 7, -10, 0), (-21 + i * 7, -9, 9), .25, GREY)
    p.box(0, -11.6, 8.8, 17, .3, 1.6, BLUE, glow=True)
    p.cyl(32, 6, 9, 1.8, 18, CREAM, "z", 12, r2=1.3)
    p.cyl(32, 6, 19.5, 2.2, 3, GLASS, "z", 8, r2=3.0)
    p.cyl(32, 6, 21.4, 3.2, .8, RED, "z", 8)
    mesh_object("terminal_body", p, root)


@model
def busdepot(root):
    p = Part()
    p.box(0, 6, 3, 30, 6, 6, 0xD8C7A0)
    p.windows(30, 6, 3.6, 1, 2.4, 9, DARK, 3, sides=("f",))
    p.box(0, -2, 4.8, 32, 11, .35, BLUE)
    for i in range(6):
        p.rod((-15 + i * 6, -6.5, 0), (-15 + i * 6, -6.5, 4.7), .16, GREY)
    p.box(0, -7.55, 5.3, 14, .2, 1.3, YELLOW, glow=True)
    mesh_object("busdepot_body", p, root)


@model
def diamond_bourse(root):
    """Surat Diamond Bourse: nine slabs hung off one central spine."""
    p = Part()
    stone = 0xC9B79C
    p.box(0, 0, 14, 96, 8, 28, stone)
    for i in range(9):
        x = -44 + i * 11
        h = 26 + 8 * math.sin((i + .5) * math.pi / 9)
        side = 1 if i % 2 == 0 else -1
        for s in (1, -1):
            d = 24 if s == side else 18
            y = s * (4 + d / 2)
            p.box(x, y, h / 2, 7, d, h, stone)
            p.cyl(x, y + s * d / 2, (h - .3) / 2, 3.5, h - .3, stone, "z", 12)
            for f in range(int(h // 3.4)):
                p.box(x, y, 2.4 + f * 3.4, 7.2, d * .92, 1.2, LIT if (f + i) % 4 == 0 else 0x41657F,
                      glow=(f + i) % 4 == 0)
    mesh_object("diamond_bourse_body", p, root)


@model
def textile_market(root):
    p = Part()
    w, d = 42, 20
    for f in range(5):
        z = f * 4
        p.box(0, 0, z + 2, w, d, 3.8, (0xE9DCC3, 0xDCCBB0)[f % 2])
        for i in range(10):
            x = -w / 2 + 2.1 + i * 4.2
            c = (PINK, TEAL, ORANGE, BLUE, YELLOW, GREEN, RED)[(i * 3 + f) % 7]
            p.box(x, -d / 2 - .1, z + 2.6, 3.4, .2, 1.1, c, glow=(i + f) % 3 == 0)
            p.box(x, -d / 2 - .1, z + 1.1, 3.0, .15, 1.7, DARK)
        p.box(0, -d / 2 - .5, z + 3.95, w + .4, 1.4, .2, GREY)
    p.box(0, -d / 2, 22, 22, .4, 3, MAROON)
    p.box(0, -d / 2 - .3, 22, 20, .1, 1.8, YELLOW, glow=True)
    for i, c in enumerate((PINK, TEAL, YELLOW, BLUE, ORANGE)):
        p.box(-14 + i * 7, -d / 2 - 1.3, 13, 2.2, .12, 12, c)
    mesh_object("textile_market_body", p, root)


@model
def temple(root):
    p = Part()
    stone, trim = 0xF0E3CF, 0xE08A4E
    p.box(0, 0, .8, 22, 26, 1.6, GREY)
    for i in range(3):
        p.box(0, -13.5 - i * .8, .65 - i * .25, 8, .8, 1.3 - i * .5, GREY)
    p.box(0, -3, 4.3, 13, 11, 5.4, stone)
    p.box(0, -8.6, 3.4, 3.2, .2, 3.6, MAROON)
    for x in (-5.5, -2.5, 2.5, 5.5):
        p.cyl(x, -9.6, 3.8, .35, 4.4, stone, "z", 8)
    p.box(0, -9.2, 6.2, 13.4, 2.4, .6, trim)
    p.ball(0, -3, 7, 4.4, 4.4, 4, stone, 14, 6, half=True)
    p.cyl(0, -3, 11.6, .25, 1.6, YELLOW, "z", 8, r2=0)
    for x, y, s in ((0, 6, 1.0), (-5.4, 4, .55), (5.4, 4, .55)):
        z = 1.6
        for k in range(7):
            sz = (8.6 - k * 1.0) * s
            p.box(x, y, z + 1.1 * s, sz, sz, 2.2 * s, stone if k % 2 == 0 else trim, taper=.88)
            z += 2.2 * s
        p.ball(x, y, z + .5 * s, 1.3 * s, 1.3 * s, .8 * s, trim)
        p.cyl(x, y, z + 1.8 * s, .2 * s, 2 * s, YELLOW, "z", 8, r2=0)
        p.rod((x, y, z + 2 * s), (x, y, z + 5 * s), .06, GREY)
        p.box(x + 1.1 * s, y, z + 4.4 * s, 2.2 * s, .06, 1.1 * s, RED)
    mesh_object("temple_body", p, root)


@model
def science_centre(root):
    p = Part()
    p.box(0, 2, 5, 30, 16, 10, BRICK)
    p.box(0, -6.2, 4.5, 12, .4, 8, GLASS)
    for i in range(5):
        p.box(-6 + i * 3, -6.5, 4.5, .25, .3, 8, WHITE)
    for z in (3, 6.5, 10.2):
        p.box(0, 2, z, 30.6, 16.6, .4, CREAM)
    p.ball(-8, 0, 10.2, 7, 7, 7.5, 0xD9DEE4, 18, 8, half=True)
    p.box(8, 2, 12.5, 9, 9, 5, GLASS)
    p.cyl(8, 2, 16.5, 7, 3, DARK, "z", 4, r2=0)
    mesh_object("science_centre_body", p, root)


@model
def gopi_talav(root):
    """Stepped lake ringed with ghats and small chhatris."""
    p = Part()
    stone = 0xD6B484
    for k in range(3):
        o, z = 20 - k * 2, 1.4 - k * .45
        for x, y, sx, sy in ((0, -o, o * 2 + 2, 2), (0, o, o * 2 + 2, 2), (-o, 0, 2, o * 2 - 2), (o, 0, 2, o * 2 - 2)):
            p.box(x, y, z / 2, sx, sy, z, stone if k % 2 == 0 else CREAM)
    p.box(0, 0, .12, 30, 30, .1, 0x2D8FA6)
    for x in (-21, 21):
        for y in (-21, 21):
            p.box(x, y, 1, 5, 5, 2, stone)
            for dx in (-1.6, 1.6):
                for dy in (-1.6, 1.6):
                    p.cyl(x + dx, y + dy, 3.6, .22, 3.2, CREAM, "z", 8)
            p.box(x, y, 5.35, 4.6, 4.6, .35, MAROON)
            p.ball(x, y, 5.5, 2, 2, 2, ORANGE, half=True)
    p.cyl(0, 0, 1.2, 1.2, 2.4, stone, "z", 8)
    p.ball(0, 0, 2.4, 1.4, 1.4, 1.4, CREAM, half=True)
    mesh_object("gopi_talav_body", p, root)


@model
def cable_pylon(root):
    """One pylon of the cable-stayed bridge; the deck runs along Y."""
    p = Part()
    for x in (-8.5, 8.5):
        p.box(x * .93, 0, 16, 1.6, 2.4, 32, WHITE, rot=(0, -math.copysign(.04, x), 0))
        for k in range(1, 8):
            top = (x * .88, 0, 16 + k * 2.1)
            for s in (-1, 1):
                p.rod(top, (x * .82, s * k * 6.2, .6), .09, 0xF2E8D8)
        p.ball(x * .86, 0, 32.4, .5, .5, .5, RED, glow=True)
    p.box(0, 0, 24, 15, 1.4, 1.2, WHITE)
    for x in (-7.2, 7.2):
        for i in range(17):
            y = -48 + i * 6
            p.rod((x, y, 0), (x, y, 1.3), .08, GREY)
            p.box(x, y, 1.4, .24, .24, .24, (PINK, TEAL, YELLOW)[i % 3], glow=True)
        p.box(x, 0, 1.15, .12, 100, .12, GREY)
    mesh_object("cable_pylon_body", p, root)


# ---------------------------------------------------------------- build
def build():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    roots = []
    for name, fn in MODELS.items():
        root = bpy.data.objects.new(name, None)
        bpy.context.scene.collection.objects.link(root)
        fn(root)
        roots.append(root)

    out = os.path.join(ROOT, "public", "models", "surat.glb")
    os.makedirs(os.path.dirname(out), exist_ok=True)
    bpy.ops.export_scene.gltf(filepath=out, export_format="GLB", export_yup=True,
                              export_texcoords=False, export_apply=False)
    print(f"exported {len(roots)} models -> {out} ({os.path.getsize(out) // 1024} KB)")

    # Lay the models out in a grid, sorted by size, for editing and preview.
    bpy.context.view_layer.update()

    def radius(r):
        return max((abs((c.matrix_world @ Vector(v))[i]) for c in r.children for v in c.bound_box for i in (0, 1)),
                   default=1)

    x = y = row = 0.0
    for r in sorted(roots, key=radius):
        s = radius(r)
        if x + 2 * s > 260:
            x, y, row = 0, y + row + 8, 0
        r.location = (x + s, y + s, 0)
        x += 2 * s + 6
        row = max(row, 2 * s)
    bpy.ops.wm.save_as_mainfile(filepath=os.path.join(ROOT, "blender", "surat_assets.blend"))
    if "--preview" in sys.argv:
        preview(y + row)


def preview(depth):
    scene = bpy.context.scene
    cam = bpy.data.objects.new("cam", bpy.data.cameras.new("cam"))
    scene.collection.objects.link(cam)
    target = Vector((130, depth / 2, 0))
    cam.location = target + Vector((0, -330, 330))
    cam.rotation_euler = (target - cam.location).to_track_quat("-Z", "Y").to_euler()
    cam.data.type = "ORTHO"
    cam.data.ortho_scale = 285
    scene.camera = cam
    sun = bpy.data.objects.new("sun", bpy.data.lights.new("sun", "SUN"))
    sun.data.energy = 3
    sun.rotation_euler = (.7, .3, .5)
    scene.collection.objects.link(sun)
    scene.world = bpy.data.worlds.new("w")
    scene.world.use_nodes = True
    bg = scene.world.node_tree.nodes["Background"]
    bg.inputs["Color"].default_value = rgb(0xBFD8EE)
    scene.render.engine = "CYCLES"
    scene.cycles.samples = 12
    scene.render.resolution_x, scene.render.resolution_y = 1800, 1400
    scene.view_settings.view_transform = "Standard"
    scene.render.filepath = os.path.join(ROOT, "blender", "preview.png")
    bpy.ops.render.render(write_still=True)


build()
