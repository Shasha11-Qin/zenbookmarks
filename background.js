/**
 * ZenBookmarks — Background Service Worker
 * 点击扩展图标时，打开 popup.html 为一个完整的标签页。
 */
chrome.action.onClicked.addListener(() => {
    chrome.tabs.create({ url: chrome.runtime.getURL('popup.html') });
});
