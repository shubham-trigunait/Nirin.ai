/** A person's picture, or Nirin when they have not added one. */
export function Face({ photo, size = 36 }: { photo?: string; size?: number }) {
  return <img className="avatar" src={photo ? `/api/photo/${photo}` : '/nirin.webp'} width={size} height={size} alt="" />;
}
