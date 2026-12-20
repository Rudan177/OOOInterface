/**
 * 全部更新页面脚本：渲染 LTS 5.3（版本 30）之后到 LTS 5.4 的全部更新记录。
 */
(function () {
    var C = WELC_CONTENT;
    var page = C.fullPage || {};

    document.getElementById('fullPageTitle').textContent = page.title || 'LTS 5.4 全部更新';
    document.getElementById('fullPageSubtitle').textContent = page.subtitle || '';
    document.getElementById('cardHeaderText').textContent = page.cardHeader || C.cardHeader;
    document.getElementById('version').textContent = VERSION;
    document.getElementById('welc-footer').textContent = C.footer;

    var backBtn = document.getElementById('backBtn');
    backBtn.textContent = page.backBtn || '返回欢迎页';

    var startBtn = document.getElementById('startBtn');
    startBtn.textContent = page.finishBtn || C.finishBtn;

    // 渲染版本数量概览
    var updates = typeof FULL_UPDATES !== 'undefined' ? FULL_UPDATES : [];
    var meta = document.getElementById('fullMeta');
    if (updates.length) {
        var firstVersion = updates[0].version;
        var lastVersion = updates[updates.length - 1].version;
        meta.textContent = firstVersion + ' → ' + lastVersion + ' · 共 ' + updates.length + ' 个版本';
    } else {
        meta.style.display = 'none';
    }

    // ---------- 渲染全部更新 ----------
    var container = document.getElementById('fullUpdates');
    container.innerHTML = '';

    updates.forEach(function (update, index) {
        var block = document.createElement('article');
        block.className = 'update-version' + (index === updates.length - 1 ? ' latest' : '');
        block.style.setProperty('--i', index);

        var head = document.createElement('div');
        head.className = 'update-version-head';

        var verNum = document.createElement('span');
        verNum.className = 'ver-num';
        verNum.textContent = update.version;

        var title = document.createElement('h2');
        title.className = 'update-version-title';
        title.textContent = update.title;

        head.appendChild(verNum);
        head.appendChild(title);

        if (index === updates.length - 1) {
            var tag = document.createElement('span');
            tag.className = 'update-tag';
            tag.textContent = '当前版本';
            head.appendChild(tag);
        }

        block.appendChild(head);

        (update.sections || []).forEach(function (section) {
            var sectionTitle = document.createElement('h3');
            sectionTitle.className = 'update-section-title';
            sectionTitle.textContent = section.heading;
            block.appendChild(sectionTitle);

            var list = document.createElement('ul');
            list.className = 'update-list';
            (section.items || []).forEach(function (item) {
                var li = document.createElement('li');
                li.textContent = item;
                list.appendChild(li);
            });
            block.appendChild(list);
        });

        container.appendChild(block);
    });

    // ---------- 交互逻辑 ----------
    startBtn.addEventListener('click', function () {
        localStorage.setItem('hasVisited', 'true');
        localStorage.setItem('welcVersion', VERSION);
        window.location.href = '../index.html';
    });

    document.addEventListener('keydown', function (e) {
        if (e.code === 'Escape') {
            e.preventDefault();
            window.location.href = backBtn.getAttribute('href');
        }
    });
})();
