type Props = {
  href: string;
  placement: 'header' | 'panel';
};

export default function GoogleSignInLink({ href, placement }: Props) {
  const image = (
    <img
      className="google-signin-asset"
      src="/google-signin/google-signin-pill.png"
      alt=""
      width="180"
      height="40"
    />
  );

  return (
    <a
      className={`google-signin-link google-signin-link-${placement}`}
      href={href}
      aria-label="Sign in with Google"
      title="Sign in with Google"
    >
      {placement === 'header' ? (
        <picture className="google-signin-picture">
          <source media="(max-width: 640px)" srcSet="/google-signin/google-signin-icon.png" />
          {image}
        </picture>
      ) : (
        image
      )}
    </a>
  );
}
