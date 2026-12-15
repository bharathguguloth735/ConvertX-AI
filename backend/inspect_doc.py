import sqlite3

conn = sqlite3.connect('convertxai.db')
c = conn.cursor()
c.execute('SELECT id, original_filename, storage_path FROM files WHERE id="2ec28b90-b044-4219-a1aa-4943a1f7c57d"')
file_row = c.fetchone()
print("FILE ROW:", file_row)

c.execute('SELECT chunk_index, content FROM document_chunks WHERE file_id="2ec28b90-b044-4219-a1aa-4943a1f7c57d" ORDER BY chunk_index LIMIT 5')
chunks = c.fetchall()
print(f"FOUND {len(chunks)} CHUNKS:")
for idx, content in chunks:
    print(f"--- CHUNK {idx} ---")
    print(repr(content[:200]))

c.execute('SELECT prompt, response FROM ai_requests WHERE file_id="2ec28b90-b044-4219-a1aa-4943a1f7c57d" ORDER BY rowid DESC LIMIT 3')
reqs = c.fetchall()
print(f"FOUND {len(reqs)} AI REQUESTS:")
for prompt, response in reqs:
    print(f"PROMPT: {repr(prompt[:100])}")
    print(f"RESPONSE: {repr(response[:200])}")
