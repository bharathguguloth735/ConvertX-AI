import urllib.request
import urllib.error
import json
import sys

if hasattr(sys.stdout, "reconfigure"):
    sys.stdout.reconfigure(encoding='utf-8')

def test_endpoints():
    print("--- Running AI Endpoints Tests ---")
    boundary = "----convertxaiTestBoundary"

    # 1. Test Classify
    body_classify = (
        f"--{boundary}\r\n"
        'Content-Disposition: form-data; name="file"; filename="invoice.txt"\r\n'
        "Content-Type: text/plain\r\n\r\n"
        "INVOICE #9982\nVendor: Acme Corp\nBill To: John Doe\nTotal: $1,200.00\r\n"
        f"--{boundary}--\r\n"
    ).encode("utf-8")

    req_classify = urllib.request.Request(
        "http://127.0.0.1:8000/api/ai/classify",
        data=body_classify,
        headers={"Content-Type": f"multipart/form-data; boundary={boundary}"}
    )
    try:
        with urllib.request.urlopen(req_classify) as resp:
            print("Classify status:", resp.status, resp.read().decode()[:200])
    except urllib.error.HTTPError as e:
        print("Classify HTTP error:", e.code, e.read().decode())
    except Exception as e:
        print("Classify error:", e)

    # 2. Test Transcribe
    body_transcribe = (
        f"--{boundary}\r\n"
        'Content-Disposition: form-data; name="file"; filename="sample.mp3"\r\n'
        "Content-Type: audio/mpeg\r\n\r\n"
        "DUMMY_MP3_AUDIO_BYTES_TESTING_PURPOSES\r\n"
        f"--{boundary}--\r\n"
    ).encode("utf-8")

    req_transcribe = urllib.request.Request(
        "http://127.0.0.1:8000/api/ai/transcribe",
        data=body_transcribe,
        headers={"Content-Type": f"multipart/form-data; boundary={boundary}"}
    )
    try:
        with urllib.request.urlopen(req_transcribe) as resp:
            print("Transcribe status:", resp.status, resp.read().decode()[:200])
    except urllib.error.HTTPError as e:
        print("Transcribe HTTP error:", e.code, e.read().decode())
    except Exception as e:
        print("Transcribe error:", e)

if __name__ == "__main__":
    test_endpoints()
