const sites = document.querySelectorAll('[data-site]');
const paths = document.querySelectorAll('.line');
const panel = document.querySelector('#selection');

function selectSite(site) {
  const id = site.dataset.site;
  sites.forEach(button => button.setAttribute('aria-pressed', button === site));
  paths.forEach((path, index) => {
    path.classList.toggle('active', id === 'HQ' || id === 'BR' + (index + 1));
  });
  panel.textContent = id + ' / IP plan';
  site.querySelectorAll('span').forEach(row => panel.append(row.cloneNode(true)));
}

sites.forEach(site => site.addEventListener('click', () => selectSite(site)));
selectSite(document.querySelector('[data-site="HQ"]'));

if ('IntersectionObserver' in window) {
  const observer = new IntersectionObserver(entries => {
    entries.forEach(entry => {
      if (entry.isIntersecting) {
        entry.target.classList.remove('waiting');
        observer.unobserve(entry.target);
      }
    });
  });
  document.querySelectorAll('section').forEach(section => {
    if (section.getBoundingClientRect().top > innerHeight) {
      section.classList.add('waiting');
      observer.observe(section);
    }
  });
}

document.querySelectorAll('[data-jump]').forEach(link => {
  link.addEventListener('click', () => {
    const site = document.querySelector('[data-site="' + link.dataset.jump + '"]');
    selectSite(site);
    site.focus({ preventScroll: true });
  });
});
