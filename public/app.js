const $ = id => document.getElementById(id);

let account = null;
let user = null;
let docs = [];
let active = null;
let filter = 'all';

let dirty = false;
let saveTimer = null;
let saving = null;
let busy = false;
let toastTimer = null;
let shareBusy = false;

let authMode = 'login';
let authBusy = false;
let selection = null;

const editor = $('editor');
const title = $('title');

const canEdit = () =>
    active?.access_role === 'owner' ||
    active?.access_role === 'editor';

const roleLabel = role =>
    role === 'owner' ? 'Owner' :
    role === 'editor' ? 'Editor' : 'Viewer';

function initials(name) {
    return (name || 'Unknown')
        .trim()
        .split(/\s+/)
        .slice(0, 2)
        .map(part => part[0])
        .join('')
        .toUpperCase();
}

function el(tag, cls, text) {
    const node = document.createElement(tag);

    if (cls) node.className = cls;
    if (text !== undefined) node.textContent = text;

    return node;
}

function toast(message) {
    $('toast').textContent = message;
    $('toast').hidden = false;

    clearTimeout(toastTimer);

    toastTimer = setTimeout(() => {
        $('toast').hidden = true;
    }, 6000);
}

async function api(path, method = 'GET', body) {
    const response = await fetch('/api' + path, {
        method,
        credentials: 'same-origin',
        headers: {
            'Content-Type': 'application/json'
        },
        ...(body !== undefined
            ? { body: JSON.stringify(body) }
            : {})
    });

    const data = await response.json().catch(() => ({}));

    if (!response.ok) {
        let message = data.error || 'Request failed.';

        if (
            response.status === 401 &&
            account &&
            !path.startsWith('/auth/')
        ) {
            message =
                'Session expired. Copy unsaved changes, ' +
                'then reload and sign in again.';

            $('footer-status').textContent = message;
        }

        const error = new Error(message);

        error.status = response.status;

        throw error;
    }

    return data;
}

function showAuthError(message = '') {
    $('auth-error').textContent = message;
    $('auth-error').hidden = !message;
}

function setAuthMode(mode) {
    authMode = mode;

    const registering = mode === 'register';

    $('auth-title').textContent = registering
        ? 'Create your account.'
        : 'Welcome back.';

    $('auth-description').textContent = registering
        ? 'Get started with your Folio workspace.'
        : 'Sign in to your Folio workspace.';

    $('name-field').hidden = !registering;
    $('auth-name').required = registering;

    $('password-hint').hidden = !registering;

    $('auth-password').autocomplete = registering
        ? 'new-password'
        : 'current-password';

    $('auth-password').value = '';

    $('auth-submit').textContent = registering
        ? 'Create account'
        : 'Sign in';

    $('auth-switch-text').textContent = registering
        ? 'Already have an account?'
        : 'New to Folio?';

    $('auth-switch').textContent = registering
        ? 'Sign in'
        : 'Create an account';

    showAuthError();
}

function showAuthView() {
    account = null;
    user = null;

    clearTimeout(saveTimer);

    docs = [];
    active = null;
    dirty = false;
    selection = null;
    filter = 'all';

    editor.replaceChildren();
    title.value = '';

    $('search').value = '';

    document.querySelectorAll('.nav').forEach(button => {
        button.classList.toggle(
            'active',
            button.dataset.filter === 'all'
        );
    });

    if ($('share-dialog').open) {
        $('share-dialog').close();
    }

    $('workspace').hidden = true;
    $('empty').hidden = false;
    $('app-shell').hidden = true;
    $('account-controls').hidden = true;
    $('auth-view').hidden = false;

    $('account-name').textContent = '';
    $('avatar').textContent = '';

    $('auth-form').reset();

    setAuthMode('login');
    renderList();
}

async function showWorkspace(authenticatedUser) {
    account = authenticatedUser;
    user = authenticatedUser.id;

    $('account-name').textContent =
        authenticatedUser.display_name;

    $('avatar').textContent =
        initials(authenticatedUser.display_name);

    $('auth-view').hidden = true;
    $('account-controls').hidden = false;
    $('app-shell').hidden = false;

    $('auth-password').value = '';

    try {
        await load();
    } catch (error) {
        toast(error.message);
    }
}

$('auth-switch').onclick = () => {
    if (authBusy) return;

    setAuthMode(
        authMode === 'login'
            ? 'register'
            : 'login'
    );
};

$('auth-form').onsubmit = async event => {
    event.preventDefault();

    if (authBusy) return;

    authBusy = true;

    $('auth-submit').disabled = true;
    $('auth-switch').disabled = true;

    showAuthError();

    const email = $('auth-email').value.trim();
    const password = $('auth-password').value;

    try {
        if (authMode === 'register') {
            const displayName =
                $('auth-name').value.trim();

            if ([...password].length < 8) {
                throw new Error(
                    'Password must contain at least 8 characters.'
                );
            }

            const result = await api('/auth/register', 'POST', {
                displayName,
                email,
                password
            });

            $('auth-form').reset();

            setAuthMode('login');

            if (result.verificationRequired) {
                if (result.verificationSent) {
                    toast(
                        'Account created. Check your email and verify your account before signing in.'
                    );
                } else {
                    toast(
                        'Account created, but verification email could not be sent. Try signing in later to request another email.'
                    );
                }
            } else {
                toast('Account created. Please sign in.');
            }

        } else {
            const result = await api(
                '/auth/login',
                'POST',
                { email, password }
            );

            $('auth-form').reset();

            await showWorkspace(result.user);
        }

    } catch (error) {
        showAuthError(error.message);

    } finally {
        authBusy = false;

        $('auth-submit').disabled = false;
        $('auth-switch').disabled = false;
    }
};

$('logout').onclick = () => navigate(async () => {
    await api('/auth/logout', 'POST');

    showAuthView();

    toast('Signed out successfully.');
});

const safeTags = new Set([
    'p', 'div', 'h1', 'h2', 'h3',
    'ul', 'ol', 'li', 'strong', 'b',
    'em', 'i', 'u', 'br', 'span'
]);

function encode(node) {
    if (node.nodeType === Node.TEXT_NODE) {
        return [node.textContent];
    }

    if (node.nodeType !== Node.ELEMENT_NODE) {
        return [];
    }

    const tag = node.tagName.toLowerCase();

    let children = Array.from(node.childNodes)
        .flatMap(encode);

    if (tag === 'span') {
        const style = node.style;

        if (
            style.fontWeight === 'bold' ||
            Number(style.fontWeight) >= 600
        ) {
            children = [{ tag: 'strong', children }];
        }

        if (style.fontStyle === 'italic') {
            children = [{ tag: 'em', children }];
        }

        if (style.textDecoration.includes('underline')) {
            children = [{ tag: 'u', children }];
        }

        return children;
    }

    return safeTags.has(tag)
        ? [{ tag, children }]
        : children;
}

function decode(node) {
    if (typeof node === 'string') {
        return document.createTextNode(node);
    }

    if (!safeTags.has(node.tag)) {
        return document.createTextNode('');
    }

    const element = el(node.tag);

    for (const child of node.children) {
        element.append(decode(child));
    }

    return element;
}

function setStatus(text) {
    $('save-status').textContent = text;
}

function wordCount() {
    $('words').textContent =
        (editor.innerText.trim().match(/\S+/g) || [])
            .length + ' words';
}

function openDoc(doc) {
    active = doc;
    dirty = false;

    clearTimeout(saveTimer);

    $('empty').hidden = true;
    $('workspace').hidden = false;

    title.value = doc.title;

    editor.replaceChildren(...doc.content.map(decode));

    wordCount();

    selection = null;

    const editable = canEdit();

    editor.contentEditable = String(editable);

    editor.setAttribute(
        'aria-readonly',
        String(!editable)
    );

    title.readOnly = !editable;
    $('save').disabled = !editable;

    document
        .querySelectorAll('.toolbar button, .toolbar select')
        .forEach(control => {
            control.disabled = !editable;
        });

    $('footer-status').textContent = editable
        ? 'Changes are saved to the server'
        : 'View-only access · Contact the owner to request editing';

    $('access-label').textContent = doc.owner_id === user
        ? 'Owned by you'
        : roleLabel(doc.access_role) +
            ' · Shared by ' +
            (doc.owner_name || 'Document owner');

    $('share').textContent = doc.owner_id === user
        ? 'Share'
        : 'Access';

    setStatus(editable ? 'All changes saved' : 'Read only');

    renderList();
}

function closeDoc() {
    active = null;
    dirty = false;

    clearTimeout(saveTimer);

    editor.replaceChildren();
    title.value = '';
    selection = null;

    $('workspace').hidden = true;
    $('empty').hidden = false;

    renderList();
}

function updateLocalList(doc) {
    const previous = docs.find(d => d.id === doc.id);

    const item = {
        id: doc.id,
        title: doc.title,
        owner_id: doc.owner_id,
        owner_name: doc.owner_name,
        updated_at: doc.updated_at,
        revision: doc.revision,
        access_role: doc.access_role,

        shared_count: doc.owner_id === user
            ? doc.shared_with.length
            : previous?.shared_count || 0
    };

    docs = [
        item,
        ...docs.filter(d => d.id !== doc.id)
    ];

    renderList();
}

function renderList() {
    const owned = docs.filter(d => d.owner_id === user);
    const shared = docs.filter(d => d.owner_id !== user);

    $('count-all').textContent = docs.length;
    $('count-owned').textContent = owned.length;
    $('count-shared').textContent = shared.length;

    const source =
        filter === 'owned' ? owned :
        filter === 'shared' ? shared : docs;

    const query = $('search').value.toLowerCase();

    const visible = source.filter(doc =>
        doc.title.toLowerCase().includes(query)
    );

    $('list-title').textContent =
        filter === 'owned' ? 'Owned by me' :
        filter === 'shared' ? 'Shared with me' :
        'All documents';

    $('list-meta').textContent =
        visible.length +
        (visible.length === 1 ? ' document' : ' documents');

    $('list').replaceChildren();

    if (!visible.length) {
        $('list').append(
            el(
                'p',
                'empty-list',
                query
                    ? 'No matching documents.'
                    : filter === 'shared'
                        ? 'Nothing shared with you yet.'
                        : 'Your documents will appear here.'
            )
        );
    }

    for (const doc of visible) {
        const button = el(
            'button',
            'doc-card' +
            (active?.id === doc.id ? ' selected' : '')
        );

        button.append(el('span', 'doc-icon', '▤'));

        const card = el('div', 'card-body');

        card.append(el('strong', '', doc.title));

        const accessText = doc.owner_id === user
            ? doc.shared_count
                ? 'Owned · Shared with ' + doc.shared_count
                : 'Owned by you'
            : roleLabel(doc.access_role) +
                ' · Shared by ' +
                (doc.owner_name || 'Document owner');

        card.append(el('small', '', accessText));

        card.append(
            el(
                'small',
                '',
                new Date(doc.updated_at).toLocaleString(
                    undefined,
                    {
                        month: 'short',
                        day: 'numeric',
                        hour: 'numeric',
                        minute: '2-digit'
                    }
                )
            )
        );

        button.append(card);

        button.onclick = () => navigate(async () => {
            openDoc(await api('/documents/' + doc.id));
        });

        $('list').append(button);
    }
}

async function load() {
    docs = await api('/documents');

    renderList();
}

function changed() {
    if (!canEdit()) return;

    dirty = true;

    setStatus('Unsaved changes');
    wordCount();

    clearTimeout(saveTimer);

    saveTimer = setTimeout(() => {
        save().catch(error => toast(error.message));
    }, 850);
}

async function save() {
    clearTimeout(saveTimer);

    if (saving) {
        await saving;

        if (dirty) return save();

        return;
    }

    if (!canEdit() || !dirty) return;

    const id = active.id;
    const revision = active.revision;

    const content = Array.from(editor.childNodes)
        .flatMap(encode);

    const name = title.value;

    dirty = false;

    setStatus('Saving…');

    saving = (async () => {
        try {
            const doc = await api(
                '/documents/' + id,
                'PUT',
                {
                    title: name,
                    content,
                    revision
                }
            );

            active = doc;

            updateLocalList(doc);

            setStatus(
                dirty
                    ? 'Unsaved changes'
                    : 'All changes saved'
            );

        } catch (error) {
            dirty = true;

            setStatus(
                error.status === 401
                    ? 'Session expired'
                    : 'Not saved'
            );

            throw error;

        } finally {
            saving = null;
        }
    })();

    await saving;

    if (dirty) return save();
}

async function navigate(action) {
    if (busy) return;

    busy = true;

    try {
        await save();
        await action();

    } catch (error) {
        toast(error.message);

    } finally {
        busy = false;
    }
}

async function create(input = {}) {
    const doc = await api('/documents', 'POST', input);

    updateLocalList(doc);

    filter = 'all';

    document.querySelectorAll('.nav')
        .forEach(button => {
            button.classList.toggle(
                'active',
                button.dataset.filter === 'all'
            );
        });

    openDoc(doc);

    editor.focus();
}

$('new').onclick =
$('empty-new').onclick = () => navigate(() => create());

$('import').onclick = () => $('file').click();

$('file').onchange = async () => {
    const file = $('file').files[0];

    $('file').value = '';

    if (!file) return;

    if (!/\.txt$/i.test(file.name) || file.size > 150000) {
        toast('Choose a .txt file no larger than 150 KB.');
        return;
    }

    try {
        const text = new TextDecoder(
            'utf-8',
            { fatal: true }
        ).decode(await file.arrayBuffer());

        await navigate(() => create({
            title:
                file.name
                    .replace(/\.txt$/i, '')
                    .slice(0, 120) || 'Imported document',
            text
        }));

    } catch {
        toast('Could not read this file. Use UTF-8 plain text.');
    }
};

document.querySelectorAll('.nav').forEach(button => {
    button.onclick = () => {
        filter = button.dataset.filter;

        document.querySelectorAll('.nav')
            .forEach(nav => {
                nav.classList.toggle(
                    'active',
                    nav === button
                );
            });

        renderList();
    };
});

$('search').oninput = renderList;

$('refresh').onclick = () => navigate(async () => {
    await load();

    if (active) {
        try {
            openDoc(await api('/documents/' + active.id));
        } catch (error) {
            closeDoc();
            toast(error.message);
        }
    }
});

title.oninput = changed;
editor.oninput = changed;

$('save').onclick = () => {
    save().catch(error => toast(error.message));
};

editor.addEventListener('paste', event => {
    if (!canEdit()) return;

    event.preventDefault();

    document.execCommand(
        'insertText',
        false,
        event.clipboardData.getData('text/plain')
    );

    changed();
});

editor.addEventListener('drop', event => {
    event.preventDefault();
});

document.addEventListener('selectionchange', () => {
    const current = getSelection();

    if (
        current.rangeCount &&
        editor.contains(current.anchorNode) &&
        editor.contains(current.focusNode)
    ) {
        selection = current.getRangeAt(0).cloneRange();

        for (const button of document.querySelectorAll('[data-command]')) {
            if (!['undo', 'redo'].includes(button.dataset.command)) {
                button.setAttribute(
                    'aria-pressed',
                    String(
                        document.queryCommandState(
                            button.dataset.command
                        )
                    )
                );
            }
        }
    }
});

function restoreSelection() {
    editor.focus();

    if (
        selection &&
        editor.contains(selection.commonAncestorContainer)
    ) {
        const current = getSelection();

        current.removeAllRanges();
        current.addRange(selection);
    }
}

document.querySelectorAll('[data-command]')
    .forEach(button => {
        button.onmousedown = event => event.preventDefault();

        button.onclick = () => {
            if (!canEdit()) return;

            restoreSelection();

            document.execCommand(
                button.dataset.command,
                false,
                null
            );

            changed();
        };
    });

$('format').onchange = () => {
    if (!canEdit()) return;

    restoreSelection();

    document.execCommand(
        'formatBlock',
        false,
        $('format').value
    );

    changed();
};

async function updateShare(method, target, role) {
    if (shareBusy || !active) return;

    shareBusy = true;

    const controls = Array.from(
        $('share-dialog').querySelectorAll(
            'button, select, input'
        )
    );

    controls.forEach(control => {
        control.disabled = true;
    });

    try {
        const payload = method === 'DELETE'
            ? { userId: target }
            : { email: target, role };

        const updated = await api(
            '/documents/' + active.id + '/shares',
            method,
            payload
        );

        openDoc(updated);
        updateLocalList(active);

        $('recipient').value = '';

        toast(
            method === 'DELETE'
                ? 'Access removed.'
                : 'Access updated.'
        );

    } catch (error) {
        toast(error.message);

    } finally {
        shareBusy = false;

        controls.forEach(control => {
            control.disabled = false;
        });

        renderShare();
    }
}

function renderShare() {
    if (!active) return;

    const owner = active.owner_id === user;

    $('share-description').textContent =
        active.title + ' · ' +
        (owner
            ? 'Manage who can view or edit this document.'
            : 'Only the owner can change access.');

    $('people').replaceChildren();

    const people = [
        {
            user_id: active.owner_id,
            display_name: owner
                ? account.display_name
                : active.owner_name || 'Document owner',
            email: owner ? account.email : '',
            role: 'owner'
        },
        ...(owner
            ? active.share_permissions
            : [{
                user_id: user,
                display_name: account.display_name,
                email: account.email,
                role: active.access_role
            }])
    ];

    for (const person of people) {
        const name =
            person.display_name || person.email || 'Unknown user';

        const row = el('div', 'person');

        const avatar = el(
            'span',
            'avatar',
            initials(name)
        );

        const info = el('div', 'person-info');

        info.append(el('strong', '', name));

        if (person.email) {
            info.append(el('small', '', person.email));
        }

        row.append(avatar, info);

        if (owner && person.role !== 'owner') {
            const select = el('select', 'person-role');

            select.setAttribute(
                'aria-label',
                'Access for ' + name
            );

            select.append(
                new Option('Viewer', 'viewer'),
                new Option('Editor', 'editor')
            );

            select.value = person.role;

            select.disabled = !person.email;

            select.onchange = () => updateShare(
                'POST',
                person.email,
                select.value
            );

            row.append(select);

            const remove = el(
                'button',
                'secondary',
                'Remove'
            );

            remove.onclick = () => updateShare(
                'DELETE',
                person.user_id
            );

            row.append(remove);

        } else {
            row.append(
                el(
                    'span',
                    'person-role',
                    roleLabel(person.role)
                )
            );
        }

        $('people').append(row);
    }

    $('grant-form').hidden = !owner;
}

$('share').onclick = () => navigate(async () => {
    const latest = await api('/documents/' + active.id);

    openDoc(latest);
    renderShare();

    $('share-dialog').showModal();
});

$('close-share').onclick = () => {
    if (!shareBusy) {
        $('share-dialog').close();
    }
};

$('share-dialog').addEventListener('cancel', event => {
    if (shareBusy) event.preventDefault();
});

$('grant-form').onsubmit = event => {
    event.preventDefault();

    const email = $('recipient').value.trim();

    if (!email) {
        toast('Enter a teammate email address.');
        return;
    }

    updateShare(
        'POST',
        email,
        $('grant-role').value
    );
};

window.addEventListener('beforeunload', event => {
    if (dirty || saving) {
        event.preventDefault();
        event.returnValue = '';
    }
});

document.addEventListener('keydown', event => {
    if (
        account &&
        (event.ctrlKey || event.metaKey) &&
        event.key === 's'
    ) {
        event.preventDefault();

        save().catch(error => toast(error.message));
    }
});

async function initialize() {
    showAuthView();

    try {
        const result = await api('/auth/me');

        await showWorkspace(result.user);

    } catch (error) {
        if (error.status !== 401) {
            showAuthError(
                'Could not verify your session. ' +
                'Please try signing in.'
            );
        }
    }
}

await initialize();