const BACKEND_URL = 'https://miniature-enigma-wvg997g4vgrfww-3000.app.github.dev/';

async function sendMessage(userText) {
  const response = await fetch(BACKEND_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ message: userText })
  });

  const data = await response.json();
  if (!response.ok) throw new Error(data.error || 'Request failed');
  
  return data.reply;
}

document.append(sendMessage("hello"));