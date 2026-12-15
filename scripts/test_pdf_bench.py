
import urllib.request
import time

boundary = "----convertxaiTestBoundary"
with open("real_test.pdf", "rb") as f:
    pdf_bytes = f.read()

body = (
    f"--{boundary}\r\n"
    'Content-Disposition: form-data; name="file"; filename="test.pdf"\r\n'
    "Content-Type: application/pdf\r\n\r\n"
).encode("utf-8") + pdf_bytes + f"\r\n--{boundary}\r\nContent-Disposition: form-data; name=\"style\"\r\n\r\ndetailed\r\n--{boundary}--\r\n".encode("utf-8")

req = urllib.request.Request(
    "http://127.0.0.1:8000/api/ai/summarize-file",
    data=body,
    headers={"Content-Type": f"multipart/form-data; boundary={boundary}"}
)
t0 = time.time()
try:
    with urllib.request.urlopen(req) as resp:
        dt = time.time() - t0
        print(f"PDF Summarize HTTP {resp.status} in {dt:.2f}s")
        data = resp.read().decode("utf-8", errors="ignore")
        print("Response sample:", data[:300])
except Exception as e:
    dt = time.time() - t0
    msg = e.read().decode() if hasattr(e, 'read') else str(e)
    print(f"PDF Summarize ERROR after {dt:.2f}s: {e} -> {msg}")
