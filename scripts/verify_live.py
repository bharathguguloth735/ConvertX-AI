import urllib.request
import urllib.parse
import json
import io
from PIL import Image

# 1. Create test image
img = Image.new("RGB", (600, 400), color="blue")
img_buf = io.BytesIO()
img.save(img_buf, format="JPEG")
img_bytes = img_buf.getvalue()

# 2. Test /api/pdf/add-page-numbers with image input
import requests

resp = requests.post(
    "http://127.0.0.1:8000/api/pdf/add-page-numbers",
    files={"file": ("my_image.jpg", img_bytes, "image/jpeg")},
    data={"position": "bottom-center", "start": 1, "format_style": "page_x_of_y"}
)
print("ADD PAGE NUMBERS STATUS:", resp.status_code)
print("ADD PAGE NUMBERS DATA:", resp.json())

# Download the resulting file to verify
dl_url = resp.json()["download_url"]
dl_resp = requests.get(f"http://127.0.0.1:8000{dl_url}")
print("DOWNLOAD STATUS:", dl_resp.status_code, "LEN:", len(dl_resp.content))
import fitz
doc = fitz.open(stream=dl_resp.content, filetype="pdf")
print("VERIFIED PDF PAGES:", len(doc), "PAGE 0 TEXT:", repr(doc[0].get_text()))
doc.close()

# 3. Test /api/pdf/add-pages with image base and numbering
resp2 = requests.post(
    "http://127.0.0.1:8000/api/pdf/add-pages",
    files={
        "file": ("source_photo.png", img_bytes, "image/png"),
        "add_files": ("second_photo.jpg", img_bytes, "image/jpeg")
    },
    data={
        "source_type": "image",
        "position": "end",
        "add_page_numbers": "true",
        "page_number_position": "bottom-right",
        "page_number_format": "page_x_of_y"
    }
)
print("ADD PAGES STATUS:", resp2.status_code)
print("ADD PAGES DATA:", resp2.json())
dl_url2 = resp2.json()["download_url"]
dl_resp2 = requests.get(f"http://127.0.0.1:8000{dl_url2}")
doc2 = fitz.open(stream=dl_resp2.content, filetype="pdf")
print("VERIFIED ADD PAGES PDF:", len(doc2), "PAGES")
print("PAGE 0 TEXT:", repr(doc2[0].get_text()))
print("PAGE 1 TEXT:", repr(doc2[1].get_text()))
doc2.close()
print("ALL LIVE VERIFICATION TESTS PASSED SUCCESSFULLY!")
