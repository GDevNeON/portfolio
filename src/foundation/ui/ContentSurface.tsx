import { foundationContent as content } from '../config/content'

const copy = {
  vi: { label: 'Nội dung chính', projects: 'Dự án', view: 'Xem', contact: 'Liên hệ với Long', invitation: 'Cùng trao đổi.' },
  en: { label: 'Main content', projects: 'Projects', view: 'View', contact: 'Contact Long', invitation: 'Let’s talk.' },
}

export function ContentSurface({ locale = 'vi' }: { locale?: keyof typeof copy }) {
  const t = copy[locale]
  return <section className="portfolioContent" lang={locale} aria-label={t.label}>
    <h2 id="projects">{t.projects}</h2>
    {content.projects.map(project => <article key={project.id} id={project.id}>
      <h3 lang="en">{project.title}</h3>
      <p lang="en">{project.description}</p>
      <a href={project.link}><span>{t.view} <span lang="en">{project.title}</span></span></a>
    </article>)}
    <h2 id="contact">{t.contact}</h2>
    <p>{t.invitation}</p>
    <a href={`mailto:${content.email}`}>Email</a>
    <a href={content.github}>GitHub</a>
  </section>
}
