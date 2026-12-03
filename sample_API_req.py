
import urllib.request
import json
import uuid

# url = "https://api.cricheroes.in/api/v1/scorecard/get-mini-scorecard/28560755"

url = "https://api.cricheroes.in/api/v1/scorecard/v2/get-scorecard/28560755"

headers = {
    "api-key": "cr!CkH3r0s",
    "udid": str(uuid.uuid4()),
    "device-type": "3",
    "User-Agent": (
        "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) "
        "AppleWebKit/605.1.15 (KHTML, like Gecko) "
        "Version/17.0 Safari/605.1.15"
    ),
    "Referer": "https://webticker.cricheroes.com/",
    "Origin": "https://webticker.cricheroes.com",
    "Accept": "application/json"
}

req = urllib.request.Request(url, headers=headers)

try:
    with urllib.request.urlopen(req, timeout=15) as response:
        data = json.loads(response.read().decode("utf-8"))

        print(json.dumps(data, indent=4))

except urllib.error.HTTPError as e:
    print("HTTP Error:", e.code)
    print(e.read().decode())

except Exception as e:
    print("Error:", str(e))
