// Clicking the toolbar icon turns the gallery on or off.
async function paint(enabled) {
  await chrome.action.setBadgeText({ text: enabled ? '' : 'OFF' });
  await chrome.action.setTitle({ title: `Image Search Gallery: ${enabled ? 'on' : 'off'}` });
}

async function isEnabled() {
  return (await chrome.storage.local.get({ enabled: true })).enabled;
}

chrome.action.onClicked.addListener(async () => {
  const enabled = !(await isEnabled());
  await chrome.storage.local.set({ enabled });
  await paint(enabled);
});

const repaint = async () => paint(await isEnabled());
chrome.runtime.onInstalled.addListener(repaint);
chrome.runtime.onStartup.addListener(repaint);

// A page the extension could not make sense of gets a "!" on the icon, in that tab only.
chrome.runtime.onMessage.addListener((message, sender) => {
  if (message.type !== 'unrecognised-page' || !sender.tab) return;
  const tabId = sender.tab.id;
  chrome.action.setBadgeText({ tabId, text: '!' });
  chrome.action.setTitle({ tabId, title: 'Image Search Gallery: Google changed its page format. An update is needed.' });
});
