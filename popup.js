/**
 * ZenBookmarks — Chrome Extension Popup Logic
 * All event binding uses DOMContentLoaded; no inline handlers.
 */

document.addEventListener('DOMContentLoaded', () => {

    // ========== Fallback Data (for non-extension environments) ==========
    const FALLBACK_DATA = [
        {
            id: 'sample',
            name: '示例书签',
            bookmarks: [
                { id: '1', title: 'Google', url: 'https://google.com', icon: 'https://www.google.com/s2/favicons?domain=google.com&sz=64' },
            ]
        }
    ];

    // ========== Chrome Bookmarks API ==========
    /**
     * 从 Chrome 书签树递归解析出分类和书签。
     * 每个文件夹映射为一个 category，每个有 url 的节点映射为一个 bookmark。
     */
    function parseBookmarkNode(node) {
        const results = [];

        // 只要是文件夹节点（没有 url 且有 children 属性）
        if (!node.url && node.children) {
            const directBookmarks = [];
            const subFolderResults = [];

            for (const child of node.children) {
                if (child.url) {
                    let domain = '';
                    try {
                        domain = new URL(child.url).hostname;
                    } catch {
                        domain = '';
                    }
                    directBookmarks.push({
                        id: child.id,
                        title: child.title || '未命名',
                        url: child.url,
                        icon: domain ? `https://www.google.com/s2/favicons?domain=${domain}&sz=64` : ''
                    });
                } else {
                    // 这是一个文件夹，递归解析
                    subFolderResults.push(...parseBookmarkNode(child));
                }
            }

            // 如果是有标题的节点，将其作为分类添加
            if (node.title) {
                results.push({
                    id: node.id,
                    name: node.title,
                    bookmarks: directBookmarks
                });
            } else if (directBookmarks.length > 0) {
                // 顶层无标题节点（如书签栏根目录）中的直接书签
                results.push({
                    id: node.id || 'uncategorized',
                    name: '书签栏',
                    bookmarks: directBookmarks
                });
            }

            // 附加子文件夹的解析结果
            results.push(...subFolderResults);
        }

        return results;
    }

    /**
     * 使用 chrome.bookmarks.getTree 获取所有书签并转换为分类结构。
     * 返回 Promise<Category[]>
     */
    function loadChromeBookmarks() {
        return new Promise((resolve, reject) => {
            if (typeof chrome === 'undefined' || !chrome.bookmarks || !chrome.bookmarks.getTree) {
                reject(new Error('chrome.bookmarks API 不可用'));
                return;
            }
            chrome.bookmarks.getTree((tree) => {
                if (chrome.runtime.lastError) {
                    reject(new Error(chrome.runtime.lastError.message));
                    return;
                }
                // tree 是一个数组，通常只有一个根节点
                let allCategories = [];
                for (const rootNode of tree) {
                    allCategories.push(...parseBookmarkNode(rootNode));
                }
                // 不再过滤空分类，以便用户可以向新创建的空分类中拖入书签
                resolve(allCategories);
            });
        });
    }

    // ========== DOM References ==========
    const searchInput = document.getElementById('search-input');
    const categoriesGrid = document.getElementById('categories-grid');

    // Add Category Header Button
    const btnAddCategoryHeader = document.getElementById('btn-add-category-header');

    // Category Modal
    const categoryModal = document.getElementById('category-modal');
    const btnCloseCatModal = document.getElementById('btn-close-cat-modal');
    const btnCancelCategory = document.getElementById('btn-cancel-category');
    const btnConfirmCategory = document.getElementById('btn-confirm-category');
    const newCategoryInput = document.getElementById('new-category-input');

    // Pagination
    const pageIndicator = document.getElementById('page-indicator');
    const btnPrevPage = document.getElementById('btn-prev-page');
    const btnNextPage = document.getElementById('btn-next-page');


    const bookmarkModal = document.getElementById('bookmark-modal');
    const bookmarkTitleInput = document.getElementById('bookmark-title-input');
    const bookmarkUrlInput = document.getElementById('bookmark-url-input');
    const btnCloseModal = document.getElementById('btn-close-modal');
    const btnCancelBookmark = document.getElementById('btn-cancel-bookmark');
    const btnConfirmBookmark = document.getElementById('btn-confirm-bookmark');

    // Context Menu
    const contextMenu = document.getElementById('context-menu');
    const contextMenuList = document.getElementById('context-menu-list');

    // ========== State ==========
    let categories = []; // All categories (fetched from Chrome)
    let displayCategories = []; // Combined and ordered categories (including Recent)
    let currentPage = 0;
    const ITEMS_PER_PAGE = 4;
    let activeAddBookmarkCategoryId = null;
    let draggedCategoryId = null;
    let activeRightClickedBookmarkId = null;
    let activeRightClickedCategoryId = null;

    // ========== Storage Helpers ==========
    // Use chrome.storage.local when running as extension, fall back to localStorage for dev.
    const storage = {
        get(key) {
            return new Promise((resolve) => {
                if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local) {
                    chrome.storage.local.get([key], (result) => {
                        resolve(result[key] || null);
                    });
                } else {
                    const val = localStorage.getItem(key);
                    resolve(val ? JSON.parse(val) : null);
                }
            });
        },
        set(key, value) {
            return new Promise((resolve) => {
                if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local) {
                    chrome.storage.local.set({ [key]: value }, resolve);
                } else {
                    localStorage.setItem(key, JSON.stringify(value));
                    resolve();
                }
            });
        }
    };

    // ========== SVG Icon Helpers ==========
    function iconPlus(size = 20) {
        return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12h14"></path><path d="M12 5v14"></path></svg>`;
    }

    function iconTrash(size = 16) {
        return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 6h18"></path><path d="M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6"></path><path d="M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2"></path></svg>`;
    }

    // ========== Rendering ==========
    function getFilteredCategories(query) {
        if (!query) return categories;
        const q = query.toLowerCase();
        return categories
            .map(cat => ({
                ...cat,
                bookmarks: cat.bookmarks.filter(b =>
                    b.title.toLowerCase().includes(q) ||
                    b.url.toLowerCase().includes(q)
                )
            }))
            .filter(cat => cat.bookmarks.length > 0 || cat.name.toLowerCase().includes(q));
    }

    function renderCategories() {
        const query = searchInput.value.trim();
        let filtered = displayCategories;

        if (query) {
            const q = query.toLowerCase();
            filtered = displayCategories.map(cat => ({
                ...cat,
                bookmarks: cat.bookmarks.filter(b =>
                    b.title.toLowerCase().includes(q) ||
                    b.url.toLowerCase().includes(q)
                )
            })).filter(cat => cat.bookmarks.length > 0 || cat.name.toLowerCase().includes(q));
        }

        // Pagination for non-search mode
        const totalPages = Math.ceil(filtered.length / ITEMS_PER_PAGE);
        if (!query) {
            const start = currentPage * ITEMS_PER_PAGE;
            filtered = filtered.slice(start, start + ITEMS_PER_PAGE);
        }

        updatePaginationUI(totalPages);

        // Clear and Render
        categoriesGrid.className = 'categories-grid';
        categoriesGrid.innerHTML = '';

        filtered.forEach((category, idx) => {
            const card = document.createElement('div');
            card.className = 'category-card';
            card.dataset.id = category.id;

            // Header (Draggable Handle)
            const header = document.createElement('div');
            header.className = 'category-header';
            header.draggable = !query; // Only draggable when not searching

            header.addEventListener('dragstart', (e) => {
                draggedCategoryId = category.id;
                card.classList.add('dragging');
                e.dataTransfer.effectAllowed = 'move';
            });

            header.addEventListener('dragend', () => {
                card.classList.remove('dragging');
                draggedCategoryId = null;
                const allCards = categoriesGrid.querySelectorAll('.category-card');
                allCards.forEach(c => c.classList.remove('drag-over'));
            });

            card.addEventListener('dragover', (e) => {
                e.preventDefault();
                if (draggedCategoryId && draggedCategoryId !== category.id) {
                    card.classList.add('drag-over');
                }
            });

            card.addEventListener('dragleave', () => {
                card.classList.remove('drag-over');
            });

            card.addEventListener('drop', (e) => {
                e.preventDefault();
                card.classList.remove('drag-over');

                // Handle Item Bookmark Drop (from old logic) or Category Reorder
                const bookmarkId = e.dataTransfer.getData('text/plain');
                if (bookmarkId && !draggedCategoryId) {
                    moveBookmark(bookmarkId, category.id);
                } else if (draggedCategoryId && draggedCategoryId !== category.id) {
                    reorderCategories(draggedCategoryId, category.id);
                }
            });

            const nameEl = document.createElement('h2');
            nameEl.className = 'category-name';
            nameEl.textContent = category.name;

            // Rename logic (disabled for Recent)
            if (category.id !== 'recent-bookmarks') {
                nameEl.title = '点击重命名';
                nameEl.addEventListener('click', (e) => {
                    e.stopPropagation(); // Prevent drag start
                    startRename(category.id, nameEl);
                });
            }

            const actions = document.createElement('div');
            actions.className = 'category-actions';

            if (category.id !== 'recent-bookmarks') {
                const addBtn = document.createElement('button');
                addBtn.className = 'btn-icon btn-icon-add';
                addBtn.innerHTML = iconPlus(20);
                addBtn.title = '添加书签';
                addBtn.addEventListener('click', () => openBookmarkModal(category.id));

                const deleteBtn = document.createElement('button');
                deleteBtn.className = 'btn-icon btn-icon-delete';
                deleteBtn.innerHTML = iconTrash(16);
                deleteBtn.title = '删除分类';
                deleteBtn.addEventListener('click', () => deleteCategory(category.id));

                actions.appendChild(addBtn);
                actions.appendChild(deleteBtn);
            }

            header.appendChild(nameEl);
            header.appendChild(actions);
            card.appendChild(header);

            // Body
            const body = document.createElement('div');
            body.className = 'category-body';

            if (category.bookmarks.length === 0) {
                const empty = document.createElement('div');
                empty.className = 'category-empty';
                empty.textContent = '暂无书签';
                body.appendChild(empty);
            } else {
                category.bookmarks.forEach(bookmark => {
                    const item = document.createElement('div');
                    item.className = 'bookmark-item';
                    item.draggable = true;
                    item.dataset.id = bookmark.id;

                    item.addEventListener('dragstart', (e) => {
                        e.stopPropagation(); // Prevent category drag
                        e.dataTransfer.setData('text/plain', bookmark.id);
                        item.classList.add('dragging');
                    });
                    item.addEventListener('dragend', () => item.classList.remove('dragging'));

                    item.addEventListener('click', () => {
                        chrome?.tabs?.create ? chrome.tabs.create({ url: bookmark.url }) : window.open(bookmark.url, '_blank');
                    });

                    // Right-click to move
                    item.addEventListener('contextmenu', (e) => {
                        e.preventDefault();
                        e.stopPropagation();
                        showContextMenu(e, bookmark.id, category.id);
                    });

                    const info = document.createElement('div');
                    info.className = 'bookmark-info';
                    const iconWrap = document.createElement('div');
                    iconWrap.className = 'bookmark-icon-wrapper';

                    if (bookmark.icon) {
                        const img = document.createElement('img');
                        img.src = bookmark.icon;
                        img.referrerPolicy = 'no-referrer';
                        img.addEventListener('error', () => {
                            img.src = `https://ui-avatars.com/api/?name=${encodeURIComponent(bookmark.title)}&background=random&size=64`;
                        });
                        iconWrap.appendChild(img);
                    } else {
                        const initial = document.createElement('div');
                        initial.className = 'bookmark-initial';
                        initial.textContent = bookmark.title.charAt(0).toUpperCase();
                        iconWrap.appendChild(initial);
                    }

                    const title = document.createElement('span');
                    title.className = 'bookmark-title';
                    title.textContent = bookmark.title;

                    info.appendChild(iconWrap);
                    info.appendChild(title);

                    const delBtn = document.createElement('button');
                    delBtn.className = 'btn-icon btn-icon-delete bookmark-delete';
                    delBtn.innerHTML = iconTrash(16);
                    delBtn.addEventListener('click', (e) => {
                        e.stopPropagation();
                        deleteBookmark(category.id, bookmark.id);
                    });

                    item.appendChild(info);
                    if (category.id !== 'recent-bookmarks') item.appendChild(delBtn);
                    body.appendChild(item);
                });
            }

            card.appendChild(body);
            categoriesGrid.appendChild(card);
        });
    }

    function updatePaginationUI(totalPages) {
        pageIndicator.textContent = `${currentPage + 1}/${Math.max(1, totalPages)}`;
        btnPrevPage.disabled = currentPage === 0;
        btnNextPage.disabled = currentPage >= totalPages - 1;

        if (totalPages <= 1) {
            btnPrevPage.style.display = 'none';
            btnNextPage.style.display = 'none';
            pageIndicator.style.display = 'none';
        } else {
            btnPrevPage.style.display = 'flex';
            btnNextPage.style.display = 'flex';
            pageIndicator.style.display = 'block';
        }
    }

    async function reorderCategories(fromId, toId) {
        const fromIdx = displayCategories.findIndex(c => c.id === fromId);
        const toIdx = displayCategories.findIndex(c => c.id === toId);
        if (fromIdx === -1 || toIdx === -1) return;

        const [moved] = displayCategories.splice(fromIdx, 1);
        displayCategories.splice(toIdx, 0, moved);

        const orderIds = displayCategories.map(c => c.id);
        await storage.set('category_order', orderIds);
        renderCategories();
    }

    function startRename(categoryId, nameEl) {
        const oldName = nameEl.textContent;
        const input = document.createElement('input');
        input.type = 'text';
        input.className = 'category-name-input';
        input.value = oldName;

        nameEl.replaceWith(input);
        input.focus();
        input.select();

        const finishRename = async () => {
            const newName = input.value.trim();
            if (newName && newName !== oldName) {
                if (typeof chrome !== 'undefined' && chrome.bookmarks && chrome.bookmarks.update) {
                    chrome.bookmarks.update(categoryId, { title: newName }, () => saveAndRender());
                } else {
                    const cat = displayCategories.find(c => c.id === categoryId);
                    if (cat) cat.name = newName;
                    renderCategories();
                }
            } else {
                input.replaceWith(nameEl);
            }
        };

        input.addEventListener('blur', finishRename);
        input.addEventListener('keydown', (e) => {
            if (e.key === 'Enter') finishRename();
            if (e.key === 'Escape') {
                input.replaceWith(nameEl);
            }
        });
    }

    // ========== Data Operations ==========
    async function saveAndRender() {
        // Refresh categories from Chrome source of truth
        try {
            categories = await loadChromeBookmarks();
        } catch (e) {
            console.error('Refresh failed:', e);
        }
        renderCategories();
    }

    function addCategory() {
        const name = newCategoryInput.value.trim();
        if (!name) return;

        if (typeof chrome !== 'undefined' && chrome.bookmarks && chrome.bookmarks.create) {
            // Find Bookmark Bar (usually parentId '1')
            // Many users prefer categories on the bookmark bar.
            chrome.bookmarks.create({ parentId: '1', title: name }, (newNode) => {
                newCategoryInput.value = '';
                searchInput.value = ''; // 添加分类后清空搜索
                closeCategoryModal();
                saveAndRender();
            });
        } else {
            // Dev Fallback
            categories.push({
                id: Date.now().toString(),
                name: name,
                bookmarks: []
            });
            storage.set('zen_bookmarks', categories); // Persist fallback data
            newCategoryInput.value = '';
            closeCategoryModal();
            renderCategories();
        }
    }

    function deleteCategory(categoryId) {
        if (!confirm('确定要删除这个分类吗？其中的书签将放回书签栏。')) return;

        if (typeof chrome !== 'undefined' && chrome.bookmarks && chrome.bookmarks.getSubTree) {
            // 获取该分类下的所有内容
            chrome.bookmarks.getSubTree(categoryId, (results) => {
                if (results && results[0]) {
                    const node = results[0];
                    const parentId = node.parentId || '1'; // 默认回退到书签栏
                    const children = node.children || [];

                    // 收集该文件夹下的所有书签（不包括子文件夹，避免递归复杂化）
                    const bookmarksToMove = children.filter(child => child.url);

                    let movedCount = 0;
                    if (bookmarksToMove.length > 0) {
                        bookmarksToMove.forEach(bm => {
                            chrome.bookmarks.move(bm.id, { parentId: parentId }, () => {
                                movedCount++;
                                // 当所有书签都移动完成后，删除文件夹
                                if (movedCount === bookmarksToMove.length) {
                                    chrome.bookmarks.remove(categoryId, () => saveAndRender());
                                }
                            });
                        });
                    } else {
                        // 如果本来就是空的，直接删除
                        chrome.bookmarks.remove(categoryId, () => saveAndRender());
                    }
                }
            });
        } else {
            // Dev Fallback
            categories = categories.filter(c => c.id !== categoryId);
            storage.set('zen_bookmarks', categories); // Persist fallback data
            renderCategories();
        }
    }

    function addBookmark() {
        const title = bookmarkTitleInput.value.trim();
        let url = bookmarkUrlInput.value.trim();
        if (!title || !url) return;

        if (!url.startsWith('http://') && !url.startsWith('https://')) {
            url = 'https://' + url;
        }

        if (typeof chrome !== 'undefined' && chrome.bookmarks && chrome.bookmarks.create) {
            chrome.bookmarks.create({
                parentId: activeAddBookmarkCategoryId,
                title: title,
                url: url
            }, () => {
                closeBookmarkModal();
                saveAndRender();
            });
        } else {
            // Dev Fallback with Persistence
            const cat = categories.find(c => c.id === activeAddBookmarkCategoryId);
            if (cat) {
                cat.bookmarks.push({
                    id: Date.now().toString(),
                    title: title,
                    url: url,
                    icon: ''
                });
                storage.set('zen_bookmarks', categories);
            }
            closeBookmarkModal();
            renderCategories();
        }
    }

    function deleteBookmark(categoryId, bookmarkId) {
        if (typeof chrome !== 'undefined' && chrome.bookmarks && chrome.bookmarks.remove) {
            chrome.bookmarks.remove(bookmarkId, () => {
                saveAndRender();
            });
        } else {
            // Dev Fallback with Persistence
            const cat = categories.find(c => c.id === categoryId);
            if (cat) {
                cat.bookmarks = cat.bookmarks.filter(b => b.id !== bookmarkId);
                storage.set('zen_bookmarks', categories);
            }
            renderCategories();
        }
    }

    function moveBookmark(bookmarkId, targetCategoryId) {
        if (typeof chrome !== 'undefined' && chrome.bookmarks && chrome.bookmarks.move) {
            chrome.bookmarks.move(bookmarkId, { parentId: targetCategoryId }, () => {
                saveAndRender();
            });
        } else {
            console.warn('Drag & Drop not available in this environment');
        }
    }

    function loadRecentBookmarks(count = 10) {
        return new Promise((resolve) => {
            if (typeof chrome !== 'undefined' && chrome.bookmarks && chrome.bookmarks.getRecent) {
                chrome.bookmarks.getRecent(count, (results) => {
                    const mapped = results.map(child => {
                        let domain = '';
                        try { domain = new URL(child.url).hostname; } catch { domain = ''; }
                        return {
                            id: child.id,
                            title: child.title || '未命名',
                            url: child.url,
                            icon: domain ? `https://www.google.com/s2/favicons?domain=${domain}&sz=64` : ''
                        };
                    });
                    resolve(mapped);
                });
            } else {
                resolve([]);
            }
        });
    }


    // ========== Recent & AI Recommendations Logic ==========
    async function refreshDisplayCategories() {
        const recent = await loadRecentBookmarks(10);
        const chromeCats = await loadChromeBookmarks();
        categories = chromeCats; // Update the global categories state

        const recentCategory = {
            id: 'recent-bookmarks',
            name: '最近使用',
            bookmarks: recent
        };

        let combined = [recentCategory, ...chromeCats];

        // Apply saved order
        const savedOrder = await storage.get('category_order');
        if (savedOrder && Array.isArray(savedOrder)) {
            const ordered = [];
            savedOrder.forEach(id => {
                const cat = combined.find(c => c.id === id);
                if (cat) ordered.push(cat);
            });
            // Add any new categories that weren't in the saved order
            combined.forEach(cat => {
                if (!ordered.find(o => o.id === cat.id)) ordered.push(cat);
            });
            combined = ordered;
        }

        displayCategories = combined;
    }


    async function saveAndRender() {
        await refreshDisplayCategories();
        renderCategories();
    }

    // ========== UI Toggles ==========
    function openCategoryModal() {
        newCategoryInput.value = '';
        categoryModal.classList.remove('hidden');
        newCategoryInput.focus();
    }

    function closeCategoryModal() {
        categoryModal.classList.add('hidden');
    }

    function openBookmarkModal(categoryId) {
        activeAddBookmarkCategoryId = categoryId;
        bookmarkTitleInput.value = '';
        bookmarkUrlInput.value = '';
        bookmarkModal.classList.remove('hidden');
        bookmarkTitleInput.focus();
    }

    function closeBookmarkModal() {
        activeAddBookmarkCategoryId = null;
        bookmarkModal.classList.add('hidden');
    }

    // ========== Context Menu Logic ==========
    function showContextMenu(e, bookmarkId, categoryId) {
        activeRightClickedBookmarkId = bookmarkId;
        activeRightClickedCategoryId = categoryId;

        populateContextMenu();

        contextMenu.classList.remove('hidden');

        // Position menu
        const menuWidth = 180;
        const menuHeight = contextMenu.offsetHeight || 200;
        const pageWidth = window.innerWidth;
        const pageHeight = window.innerHeight;

        let x = e.clientX;
        let y = e.clientY;

        if (x + menuWidth > pageWidth) x = pageWidth - menuWidth - 10;
        if (y + menuHeight > pageHeight) y = pageHeight - menuHeight - 10;

        contextMenu.style.left = `${x}px`;
        contextMenu.style.top = `${y}px`;
    }

    function closeContextMenu() {
        contextMenu.classList.add('hidden');
        activeRightClickedBookmarkId = null;
        activeRightClickedCategoryId = null;
    }

    function populateContextMenu() {
        contextMenuList.innerHTML = '';

        // Filter out logical categories and current category
        const folders = categories.filter(c => c.id !== 'recent-bookmarks' && c.id !== activeRightClickedCategoryId);

        if (folders.length === 0) {
            const empty = document.createElement('div');
            empty.className = 'context-menu-item';
            empty.textContent = '没有其他分组';
            empty.style.opacity = '0.5';
            empty.style.cursor = 'default';
            contextMenuList.appendChild(empty);
            return;
        }

        folders.forEach(folder => {
            const item = document.createElement('div');
            item.className = 'context-menu-item';
            item.textContent = folder.name;
            item.title = `移动到 ${folder.name}`;
            item.addEventListener('click', () => {
                moveBookmark(activeRightClickedBookmarkId, folder.id);
                closeContextMenu();
            });
            contextMenuList.appendChild(item);
        });
    }

    // ========== Event Bindings ==========
    // Search
    searchInput.addEventListener('input', () => {
        currentPage = 0;
        renderCategories();
    });

    // Pagination
    btnPrevPage.addEventListener('click', () => {
        if (currentPage > 0) {
            currentPage--;
            categoriesGrid.style.opacity = '0';
            setTimeout(() => {
                renderCategories();
                categoriesGrid.className = 'categories-grid slide-right';
                categoriesGrid.style.opacity = '1';
            }, 150);
        }
    });

    btnNextPage.addEventListener('click', () => {
        const totalPages = Math.ceil(displayCategories.length / ITEMS_PER_PAGE);
        if (currentPage < totalPages - 1) {
            currentPage++;
            categoriesGrid.style.opacity = '0';
            setTimeout(() => {
                renderCategories();
                categoriesGrid.className = 'categories-grid slide-left';
                categoriesGrid.style.opacity = '1';
            }, 150);
        }
    });


    // Add Category
    btnAddCategoryHeader.addEventListener('click', openCategoryModal);
    btnCloseCatModal.addEventListener('click', closeCategoryModal);
    btnCancelCategory.addEventListener('click', closeCategoryModal);
    btnConfirmCategory.addEventListener('click', addCategory);

    // ... (Add listener for category modal Enter)
    newCategoryInput.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') addCategory();
        if (e.key === 'Escape') closeCategoryModal();
    });

    // Bookmark Modal
    btnCloseModal.addEventListener('click', closeBookmarkModal);
    btnCancelBookmark.addEventListener('click', closeBookmarkModal);
    btnConfirmBookmark.addEventListener('click', addBookmark);
    bookmarkUrlInput.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') addBookmark();
    });

    // Close modals on background click
    [bookmarkModal, categoryModal].forEach(modal => {
        modal.addEventListener('click', (e) => {
            if (e.target === modal) {
                closeBookmarkModal();
                closeCategoryModal();
            }
        });
    });

    // Close context menu on any click outside
    document.addEventListener('click', (e) => {
        if (!contextMenu.contains(e.target)) {
            closeContextMenu();
        }
    });

    // Close context menu on scroll
    window.addEventListener('scroll', closeContextMenu, true);

    // ========== Init ==========
    async function init() {
        await saveAndRender();
        console.log('ZenBookmarks initialized with pagination and reordering');
    }

    init();
});
