import re

with open('frontend/src/utils/tools.ts', 'r', encoding='utf-8') as f:
    tools_content = f.read()

with open('frontend/src/App.tsx', 'r', encoding='utf-8') as f:
    app_content = f.read()

routes_in_tools = re.findall(r"route:\s*['\"]([^'?\"]+)", tools_content)
routes_in_tools = sorted(list(set(routes_in_tools)))

missing = []
for r in routes_in_tools:
    if f'path="{r}"' not in app_content and f"path='{r}'" not in app_content:
        missing.append(r)

print('Total unique routes in tools.ts:', len(routes_in_tools))
print('Missing routes in App.tsx:', missing)
