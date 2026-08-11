export default function Icon({ name, className }) {
  return <i className={`ti ti-${name}${className ? ` ${className}` : ''}`} aria-hidden="true" />;
}
