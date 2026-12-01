(function () {
    'use strict';

    const WISHLIST_KEY = 'vigilix_wishlist_v1';
    const USER_CACHE_KEY = 'vigilix_user_cache_v1';
    const LOCAL_USERS_KEY = 'vigilix_local_users_v1';
    const LOCAL_ADMIN_SEED = {
        id: 1,
        nombre: 'Administrador Vigilix',
        correo: 'admin@vigilix.pe',
        celular: '987654321',
        rol: 'admin',
        direccion: 'Av. Javier Prado Este, San Isidro',
        distrito: 'Lima',
        favoritos: [],
        creado_en: '2026-11-29 00:00:00',
        password: 'VigilixAdmin2026!'
    };

    function getLocalUsers() {
        const list = readJson(LOCAL_USERS_KEY, []);
        const users = Array.isArray(list) ? list : [];
        if (!users.some(u => u.rol === 'admin')) {
            users.unshift({ ...LOCAL_ADMIN_SEED });
            writeJson(LOCAL_USERS_KEY, users);
        }
        return users;
    }

    const inSubdir = /\/checkout\//.test(location.pathname);
    const BASE = inSubdir ? '../' : '';

    let currentUser = null;
    let backendOnline = true;
    let readyResolve;
    const readyPromise = new Promise(resolve => { readyResolve = resolve; });

    function readJson(key, fallback) {
        try {
            const val = JSON.parse(localStorage.getItem(key));
            return val ?? fallback;
        } catch (e) {
            return fallback;
        }
    }

    function writeJson(key, val) {
        localStorage.setItem(key, JSON.stringify(val));
    }

    function getWishlist() {
        if (currentUser && Array.isArray(currentUser.favoritos)) return currentUser.favoritos;
        const local = readJson(WISHLIST_KEY, []);
        return Array.isArray(local) ? local : [];
    }

    function isFavorite(sku) {
        return getWishlist().includes(sku);
    }

    async function toggleFavorite(sku) {
        const list = [...getWishlist()];
        const idx = list.indexOf(sku);
        const added = idx === -1;
        if (added) list.push(sku);
        else list.splice(idx, 1);

        writeJson(WISHLIST_KEY, list);
        if (currentUser) {
            currentUser.favoritos = list;
            writeJson(USER_CACHE_KEY, currentUser);
            if (backendOnline) {
                try {
                    await fetch(`${BASE}api/auth.php?action=wishlist`, {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({ favoritos: list })
                    });
                } catch (e) {}
            }
        }
        window.dispatchEvent(new CustomEvent('vigilix:wishlist-updated', { detail: list }));
        return added;
    }

    function syncHeaderUI() {
        document.querySelectorAll('[data-account-link]').forEach(link => {
            if (currentUser) {
                const firstName = (currentUser.nombre || 'Mi cuenta').split(' ')[0];
                const isAdmin = currentUser.rol === 'admin';
                link.innerHTML = `<i class="fa-solid ${isAdmin ? 'fa-user-shield' : 'fa-user-check'}"></i><span>${escapeText(firstName)}</span>`;
                link.title = `Cuenta de ${currentUser.nombre}`;
                link.classList.add('logged-in');
            } else {
                link.innerHTML = `<i class="fa-regular fa-user"></i><span>Ingresar</span>`;
                link.title = 'Iniciar sesión o crear cuenta';
                link.classList.remove('logged-in');
            }
        });

        const isAdmin = Boolean(currentUser && currentUser.rol === 'admin');
        document.querySelectorAll('[data-admin-only]').forEach(el => {
            el.classList.toggle('hidden', !isAdmin);
        });
        document.querySelectorAll('[data-client-only]').forEach(el => {
            el.classList.toggle('hidden', isAdmin);
        });
    }

    function escapeText(str) {
        return String(str || '').replace(/[&<>'"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', "'": '&#39;', '"': '&quot;' }[c]));
    }

    function setUser(user) {
        currentUser = user || null;
        if (currentUser) {
            // Unir favoritos locales previos con los de la cuenta
            const localFavs = readJson(WISHLIST_KEY, []);
            const merged = [...new Set([...(currentUser.favoritos || []), ...(Array.isArray(localFavs) ? localFavs : [])])];
            currentUser.favoritos = merged;
            writeJson(WISHLIST_KEY, merged);
            writeJson(USER_CACHE_KEY, currentUser);
        } else {
            localStorage.removeItem(USER_CACHE_KEY);
        }
        syncHeaderUI();
        window.dispatchEvent(new CustomEvent('vigilix:auth-changed', { detail: currentUser }));
    }

    async function loadSession() {
        try {
            const res = await fetch(`${BASE}api/auth.php?action=me`, { credentials: 'same-origin' });
            if (res.ok) {
                const text = await res.text();
                const data = JSON.parse(text);
                if (data && data.ok) {
                    backendOnline = true;
                    setUser(data.user || null);
                    readyResolve(currentUser);
                    return;
                }
            }
        } catch (e) {}
        backendOnline = false;
        getLocalUsers();
        const cached = readJson(USER_CACHE_KEY, null);
        setUser(cached);
        readyResolve(currentUser);
    }

    async function login(correo, password) {
        const email = String(correo || '').trim().toLowerCase();
        if (backendOnline) {
            try {
                const res = await fetch(`${BASE}api/auth.php?action=login`, {
                    method: 'POST',
                    credentials: 'same-origin',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ correo: email, password })
                });
                if (res.status === 503 || res.status === 404) {
                    backendOnline = false;
                } else {
                    const data = await res.json();
                    if (!data.ok) throw new Error(data.mensaje || 'Error al iniciar sesión');
                    setUser(data.user);
                    return data.user;
                }
            } catch (err) {
                if (err instanceof SyntaxError || err.message === 'Failed to fetch') {
                    backendOnline = false;
                } else {
                    throw err;
                }
            }
        }
        // Respaldo en modo local (sin PHP/MySQL)
        const users = getLocalUsers();
        const found = users.find(u => u.correo === email && u.password === password);
        if (!found) throw new Error('Correo o contraseña incorrectos.');
        const { password: _, ...safeUser } = found;
        setUser(safeUser);
        return safeUser;
    }

    async function register({ nombre, correo, celular, password }) {
        const email = String(correo || '').trim().toLowerCase();
        if (backendOnline) {
            try {
                const res = await fetch(`${BASE}api/auth.php?action=register`, {
                    method: 'POST',
                    credentials: 'same-origin',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ nombre, correo: email, celular, password })
                });
                if (res.status === 503 || res.status === 404) {
                    backendOnline = false;
                } else {
                    const data = await res.json();
                    if (!data.ok) throw new Error(data.mensaje || 'No se pudo registrar');
                    setUser(data.user);
                    return data.user;
                }
            } catch (err) {
                if (err instanceof SyntaxError || err.message === 'Failed to fetch') {
                    backendOnline = false;
                } else {
                    throw err;
                }
            }
        }
        // Respaldo en modo local (sin PHP/MySQL)
        const users = getLocalUsers();
        if (users.some(u => u.correo === email)) throw new Error('Ya existe una cuenta con ese correo.');
        const created = {
            id: Date.now(),
            nombre,
            correo: email,
            celular: celular || '',
            rol: 'cliente',
            direccion: '',
            distrito: '',
            favoritos: getWishlist(),
            creado_en: new Date().toISOString()
        };
        users.push({ ...created, password });
        writeJson(LOCAL_USERS_KEY, users);
        setUser(created);
        return created;
    }

    async function logout() {
        if (backendOnline) {
            try {
                await fetch(`${BASE}api/auth.php?action=logout`, { method: 'POST', credentials: 'same-origin' });
            } catch (e) {}
        }
        setUser(null);
    }

    async function updateProfile(payload) {
        if (!currentUser) throw new Error('Debes iniciar sesión.');
        if (backendOnline) {
            const res = await fetch(`${BASE}api/auth.php?action=profile`, {
                method: 'POST',
                credentials: 'same-origin',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(payload)
            });
            const data = await res.json();
            if (!data.ok) throw new Error(data.mensaje || 'No se pudo guardar.');
            setUser(data.user);
            return data.user;
        }
        const updated = { ...currentUser, ...payload };
        setUser(updated);
        return updated;
    }

    async function changePassword(currentPassword, newPassword) {
        if (!currentUser) throw new Error('Debes iniciar sesión.');
        if (String(newPassword || '').length < 6) throw new Error('La nueva contraseña debe tener al menos 6 caracteres.');
        if (backendOnline) {
            const res = await fetch(`${BASE}api/auth.php?action=change_password`, {
                method: 'POST',
                credentials: 'same-origin',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ current_password: currentPassword, new_password: newPassword })
            });
            const data = await res.json();
            if (!data.ok) throw new Error(data.mensaje || 'No se pudo cambiar la contraseña.');
            return true;
        }
        const users = getLocalUsers();
        const hit = users.find(u => u.correo === currentUser.correo);
        if (!hit || hit.password !== currentPassword) throw new Error('La contraseña actual es incorrecta.');
        hit.password = newPassword;
        writeJson(LOCAL_USERS_KEY, users);
        return true;
    }

    async function getOrders() {
        if (!currentUser) return [];
        if (backendOnline) {
            try {
                const res = await fetch(`${BASE}api/auth.php?action=my_orders`, {
                    method: 'POST',
                    credentials: 'same-origin',
                    headers: { 'Content-Type': 'application/json' },
                    body: '{}'
                });
                const data = await res.json();
                if (data && data.ok) return data.orders || [];
            } catch (e) {}
        }
        const localOrders = readJson('vigilix_local_orders_v1', []);
        if (Array.isArray(localOrders) && localOrders.length) {
            return localOrders.filter(o => o.cliente_correo === currentUser.correo || currentUser.rol === 'admin');
        }
        const last = window.VigilixCommerce ? window.VigilixCommerce.getLastOrder() : null;
        return last ? [{
            codigo_pedido: last.id,
            total: last.total,
            estado: last.status,
            metodo_pago: last.paymentMethod,
            detalle_pago: last.paymentDetail,
            creado_en: last.createdAt,
            items: last.items || []
        }] : [];
    }

    async function getQuotes() {
        if (!currentUser) return [];
        const userEmail = String(currentUser.correo || '').toLowerCase().trim();
        const userId = Number(currentUser.id || 0);
        const matchesUser = q => (
            (userId > 0 && Number(q.usuario_id || 0) === userId) ||
            (userEmail !== '' && String(q.correo || '').toLowerCase().trim() === userEmail) ||
            currentUser.rol === 'admin'
        );

        let serverQuotes = [];
        if (backendOnline) {
            try {
                const res = await fetch(`${BASE}api/auth.php?action=my_quotes`, {
                    method: 'POST',
                    credentials: 'same-origin',
                    headers: { 'Content-Type': 'application/json' },
                    body: '{}'
                });
                const data = await res.json();
                if (data && data.ok && Array.isArray(data.quotes)) {
                    serverQuotes = data.quotes;
                }
            } catch (e) {}
        }

        const localQuotes = readJson('vigilix_local_quotes_v1', []);
        const filteredLocal = Array.isArray(localQuotes) ? localQuotes.filter(matchesUser) : [];
        if (!serverQuotes.length) return filteredLocal;

        const seen = new Set(serverQuotes.map(q => String(q.codigo_cotizacion || q.id)));
        const merged = [...serverQuotes];
        filteredLocal.forEach(q => {
            const key = String(q.codigo_cotizacion || q.id);
            if (!seen.has(key)) merged.push(q);
        });
        return merged;
    }

    function checkoutAuthUrl(targetPath = 'checkout/envio.html') {
        return `${BASE}cuenta.html?next=${encodeURIComponent(targetPath)}&motivo=compra`;
    }

    async function requireAuthForCheckout(targetPath = 'checkout/envio.html') {
        const user = await readyPromise;
        if (!user) {
            location.replace(checkoutAuthUrl(targetPath));
            return false;
        }
        return true;
    }

    document.addEventListener('DOMContentLoaded', () => {
        syncHeaderUI();
    });

    loadSession();

    window.VigilixAuth = {
        ready: () => readyPromise,
        getUser: () => currentUser,
        isLoggedIn: () => Boolean(currentUser),
        isAdmin: () => Boolean(currentUser && currentUser.rol === 'admin'),
        isBackendOnline: () => backendOnline,
        login,
        register,
        logout,
        updateProfile,
        changePassword,
        getOrders,
        getQuotes,
        getWishlist,
        isFavorite,
        toggleFavorite,
        checkoutAuthUrl,
        requireAuthForCheckout,
        syncHeaderUI
    };
})();
