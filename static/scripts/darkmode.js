document.addEventListener('DOMContentLoaded', () => {
    document.getElementById('dark-mode')?.addEventListener('click', () => {
        const theme = document.documentElement.getAttribute('data-bs-theme') === 'light' ? 'dark' : 'light';
        try {
            localStorage.setItem('dark_mode', theme);
        } catch {
            // make sure toggle still works when no localstorage available
        }
        document.documentElement.setAttribute('data-bs-theme', theme);
    });
});
