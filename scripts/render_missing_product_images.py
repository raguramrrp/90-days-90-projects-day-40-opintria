from pathlib import Path
from PIL import Image, ImageDraw, ImageFilter, ImageFont

OUT_DIR = Path(__file__).resolve().parents[1] / "frontend" / "public" / "product-images"
SIZE = 2048  # 2x supersampling -> resize to 1024x1024 for smooth anti-aliasing


def _load_font(size: int, bold: bool = False):
    candidates = [
        "C:/Windows/Fonts/arialbd.ttf" if bold else "C:/Windows/Fonts/arial.ttf",
        "C:/Windows/Fonts/segoeuib.ttf" if bold else "C:/Windows/Fonts/segoeui.ttf",
    ]
    for path in candidates:
        if Path(path).exists():
            return ImageFont.truetype(path, size)
    return ImageFont.load_default()


def _new_canvas():
    return Image.new("RGB", (SIZE, SIZE), (255, 255, 255))


def _add_shadow(img: Image.Image, box: tuple[int, int, int, int], blur: int = 55, alpha: int = 45):
    shadow_layer = Image.new("RGBA", img.size, (0, 0, 0, 0))
    draw = ImageDraw.Draw(shadow_layer)
    draw.ellipse(box, fill=(15, 23, 42, alpha))
    shadow_layer = shadow_layer.filter(ImageFilter.GaussianBlur(blur))
    base = img.convert("RGBA")
    base.alpha_composite(shadow_layer)
    return base


def render_air_fryer(out_path: Path):
    img = _new_canvas()
    base = _add_shadow(img, (440, 1660, 1608, 1810), blur=60, alpha=55)
    draw = ImageDraw.Draw(base)

    # Subtle rear feet
    draw.rounded_rectangle((580, 1670, 690, 1745), radius=24, fill=(22, 26, 33))
    draw.rounded_rectangle((1358, 1670, 1468, 1745), radius=24, fill=(22, 26, 33))

    # Main rounded matte-black barrel body with horizontal specular gradient
    body_left, body_top, body_right, body_bottom = 500, 360, 1548, 1715
    body_mask = Image.new("L", base.size, 0)
    ImageDraw.Draw(body_mask).rounded_rectangle(
        (body_left, body_top, body_right, body_bottom), radius=240, fill=255
    )

    grad = Image.new("RGBA", base.size, (0, 0, 0, 0))
    gdraw = ImageDraw.Draw(grad)
    w = body_right - body_left
    for x in range(body_left, body_right):
        t = (x - body_left) / w
        # Studio cylindrical sheen
        if t < 0.28:
            lum = int(28 + (t / 0.28) * 28)
        elif t < 0.55:
            lum = int(56 - ((t - 0.28) / 0.27) * 24)
        else:
            lum = int(32 - ((t - 0.55) / 0.45) * 12)
        gdraw.line([(x, body_top), (x, body_bottom)], fill=(lum, lum + 3, lum + 8, 255))
    base.paste(grad, (0, 0), body_mask)

    draw = ImageDraw.Draw(base)
    # Top angled glossy bezel & control panel
    draw.ellipse((530, 320, 1518, 690), fill=(36, 41, 50), outline=(58, 65, 78), width=4)
    draw.ellipse((580, 355, 1468, 655), fill=(20, 24, 31))

    # Digital display readout + 7 preset dots
    font_big = _load_font(68, bold=True)
    font_sm = _load_font(28, bold=True)
    draw.text((925, 455), "180°", fill=(235, 244, 255), font=font_big)
    draw.text((968, 532), "15m", fill=(148, 197, 255), font=font_sm)
    for idx in range(7):
        px = 700 + idx * 105
        py = 595 - int(22 * (1 - abs(idx - 3) / 3.5))
        draw.ellipse((px - 12, py - 12, px + 12, py + 12), fill=(190, 215, 245))

    # Basket seam line
    draw.arc((500, 1020, 1548, 1210), start=10, end=170, fill=(14, 16, 20), width=10)
    draw.arc((500, 1026, 1548, 1216), start=12, end=168, fill=(66, 73, 86), width=4)

    # Brushed chrome accent badge
    draw.rounded_rectangle((940, 1135, 1108, 1175), radius=10, fill=(165, 174, 188))

    # Ergonomic basket handle
    draw.rounded_rectangle((955, 1210, 1093, 1560), radius=48, fill=(18, 21, 26), outline=(62, 69, 82), width=5)
    draw.rounded_rectangle((978, 1235, 1070, 1525), radius=34, fill=(38, 43, 52))
    draw.rounded_rectangle((1002, 1255, 1022, 1500), radius=10, fill=(75, 84, 98))

    final = base.convert("RGB").resize((1024, 1024), Image.Resampling.LANCZOS)
    final.save(out_path, quality=94)


def _smooth_poly(pts: list[tuple[float, float]], steps: int = 12) -> list[tuple[float, float]]:
    out = []
    n = len(pts)
    for i in range(n):
        p0 = pts[(i - 1) % n]
        p1 = pts[i]
        p2 = pts[(i + 1) % n]
        p3 = pts[(i + 2) % n]
        for s in range(steps):
            t = s / steps
            t2, t3 = t * t, t * t * t
            x = 0.5 * ((2 * p1[0]) + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3)
            y = 0.5 * ((2 * p1[1]) + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3)
            out.append((x, y))
    return out


def render_running_shoes(out_path: Path):
    img = _new_canvas()
    base = _add_shadow(img, (290, 1420, 1790, 1605), blur=60, alpha=50)
    draw = ImageDraw.Draw(base)

    # Background rear shoe (curved pair depth)
    rear_upper = _smooth_poly([
        (395, 1230), (455, 945), (620, 880), (775, 995), (1040, 955),
        (1345, 1070), (1640, 1170), (1685, 1270), (1560, 1340), (445, 1345),
    ])
    draw.polygon(rear_upper, fill=(24, 28, 36))
    draw.polygon(_smooth_poly([(395, 1305), (1675, 1265), (1650, 1375), (410, 1410)]), fill=(224, 229, 236))

    # Foreground shoe — Smooth curved engineered knit upper
    upper_pts = _smooth_poly([
        (335, 1290), (358, 1070), (435, 950), (565, 920), (685, 1015),
        (830, 1015), (1055, 970), (1385, 1110), (1675, 1215), (1730, 1315),
        (1615, 1390), (365, 1405),
    ])
    draw.polygon(upper_pts, fill=(32, 37, 46))

    for mx in range(440, 1580, 28):
        for my in range(1040, 1320, 26):
            if mx > 980 and my < 1130:
                continue
            draw.ellipse((mx, my, mx + 7, my + 7), fill=(48, 55, 68))

    draw.polygon(_smooth_poly([(435, 950), (575, 912), (715, 1020), (560, 1062)]), fill=(45, 52, 64))
    draw.polygon(_smooth_poly([(785, 1010), (960, 928), (1070, 978), (860, 1060)]), fill=(42, 48, 60))

    for lx, ly in [(940, 985), (1015, 1020), (1090, 1055), (1165, 1090)]:
        draw.line([(lx, ly), (lx + 55, ly + 40)], fill=(210, 216, 226), width=14)

    draw.line([(720, 1270), (920, 1135), (1140, 1250)], fill=(78, 92, 114), width=22)
    draw.line([(785, 1285), (965, 1160), (1195, 1265)], fill=(58, 70, 90), width=16)

    midsole_pts = _smooth_poly([
        (320, 1365), (750, 1385), (1250, 1365), (1730, 1298),
        (1748, 1392), (1580, 1482), (980, 1522), (420, 1512), (308, 1455),
    ])
    draw.polygon(midsole_pts, fill=(244, 246, 250), outline=(216, 222, 232), width=4)
    draw.line([(355, 1435), (1020, 1455), (1695, 1360)], fill=(224, 229, 238), width=8)
    draw.rounded_rectangle((370, 1405, 560, 1465), radius=24, fill=(36, 87, 214))

    draw.polygon(
        _smooth_poly([(340, 1485), (1000, 1522), (1690, 1425), (1672, 1462), (990, 1552), (355, 1522)]),
        fill=(25, 29, 36),
    )

    final = base.convert("RGB").resize((1024, 1024), Image.Resampling.LANCZOS)
    final.save(out_path, quality=94)


def render_niacinamide_serum(out_path: Path):
    img = _new_canvas()
    base = _add_shadow(img, (680, 1650, 1368, 1790), blur=55, alpha=45)
    draw = ImageDraw.Draw(base)

    # Bottle body (frosted amber glass)
    b_left, b_top, b_right, b_bottom = 735, 725, 1313, 1700
    bottle_mask = Image.new("L", base.size, 0)
    ImageDraw.Draw(bottle_mask).rounded_rectangle(
        (b_left, b_top, b_right, b_bottom), radius=95, fill=255
    )

    glass = Image.new("RGBA", base.size, (0, 0, 0, 0))
    gdraw = ImageDraw.Draw(glass)
    w = b_right - b_left
    for x in range(b_left, b_right):
        t = (x - b_left) / w
        if t < 0.22:
            r, g, b = int(145 + t * 280), int(92 + t * 210), int(38 + t * 110)
        elif t < 0.45:
            r, g, b = 222, 162, 84
        elif t < 0.78:
            r, g, b = int(218 - (t - 0.45) * 160), int(156 - (t - 0.45) * 140), int(78 - (t - 0.45) * 90)
        else:
            r, g, b = 135, 86, 36
        gdraw.line([(x, b_top), (x, b_bottom)], fill=(r, g, b, 255))
    base.paste(glass, (0, 0), bottle_mask)

    draw = ImageDraw.Draw(base)
    # Specular vertical glass highlight
    draw.rounded_rectangle((782, 765, 825, 1650), radius=18, fill=(248, 222, 175, 165))
    # Bottle neck & matte black dropper collar
    draw.rounded_rectangle((900, 610, 1148, 745), radius=24, fill=(175, 120, 55))
    draw.rounded_rectangle((880, 485, 1168, 635), radius=26, fill=(26, 30, 38), outline=(55, 62, 74), width=4)
    for ry in range(510, 615, 18):
        draw.line([(892, ry), (1156, ry)], fill=(45, 52, 63), width=4)

    # Dropper rubber bulb
    draw.rounded_rectangle((945, 250, 1103, 505), radius=76, fill=(30, 34, 42))
    draw.rounded_rectangle((970, 275, 1002, 470), radius=14, fill=(58, 65, 78))

    # Clean white apothecary wrap-around label
    draw.rounded_rectangle((740, 920, 1308, 1520), radius=12, fill=(252, 252, 253), outline=(228, 231, 236), width=4)
    draw.line([(740, 1025), (1308, 1025)], fill=(228, 231, 236), width=3)

    f_brand = _load_font(44, bold=True)
    f_title = _load_font(48, bold=True)
    f_sub = _load_font(34, bold=False)
    f_small = _load_font(28, bold=False)

    draw.text((785, 955), "Minimalist", fill=(32, 37, 45), font=f_brand)
    draw.text((785, 1075), "Niacinamide", fill=(32, 37, 45), font=f_title)
    draw.text((785, 1138), "10% + Zinc 1%", fill=(36, 87, 214), font=f_sub)
    draw.text((785, 1230), "Face Serum for Blemish Control", fill=(105, 117, 134), font=f_small)
    draw.text((785, 1440), "30 ml / 1 fl oz", fill=(105, 117, 134), font=f_small)

    final = base.convert("RGB").resize((1024, 1024), Image.Resampling.LANCZOS)
    final.save(out_path, quality=94)


if __name__ == "__main__":
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    render_air_fryer(OUT_DIR / "philips-air-fryer.jpg")
    render_running_shoes(OUT_DIR / "asics-gel-nimbus-26.jpg")
    render_niacinamide_serum(OUT_DIR / "minimalist-niacinamide-serum.jpg")
    print("Rendered 3 studio product images in", OUT_DIR)
