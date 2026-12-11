import './ChannelAvatar.css';

interface ChannelAvatarProps {
  channelName: string;
  pictureUrl?: string | null;
  size?: 'small' | 'large';
}

// Foto del canal; si no en té (p. ex. canals del catàleg), es mostra la inicial del nom
export const ChannelAvatar = ({ channelName, pictureUrl, size = 'small' }: ChannelAvatarProps) => {
  const className = `channel-avatar channel-avatar--${size}`;

  if (pictureUrl) {
    return <img src={pictureUrl} alt="" className={className} referrerPolicy="no-referrer" />;
  }

  const initial = channelName.trim().charAt(0).toUpperCase() || '?';
  return (
    <span className={`${className} channel-avatar--default`} aria-hidden="true" data-testid="channel-avatar-default">
      {initial}
    </span>
  );
};

export default ChannelAvatar;
