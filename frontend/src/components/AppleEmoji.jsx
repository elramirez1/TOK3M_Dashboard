import React from 'react';

const AVAILABLE_CODES = new Set([
  '1f310', '1f399', '1f3a7', '1f3ad', '1f3af', '1f3c1', '1f3c6', '1f3e2',
  '1f449', '1f44b', '1f454', '1f464', '1f465', '1f468-200d-1f4bc', '1f4a1',
  '1f4ac', '1f4b0', '1f4b3', '1f4bc', '1f4be', '1f4c5', '1f4c8', '1f4ca',
  '1f4cb', '1f4cc', '1f4d0', '1f4d1', '1f4dc', '1f4dd', '1f4de', '1f4e5',
  '1f4f5', '1f500', '1f504', '1f507', '1f50d', '1f50e', '1f525', '1f534',
  '1f5c4', '1f5e3', '1f680', '1f6a8', '1f6ab', '1f6e1', '1f7e1', '1f7e2',
  '1f916', '1f91d', '1f92c', '1f947', '1f948', '1f949', '1f9ca', '1f9e0',
  '23f1', '23f3', '23f9', '2601', '2696', '2699', '26a0', '26a1', '26aa',
  '2705', '270d', '270f', '2728', '274c', '2753'
]);

function emojiToCode(emoji) {
  if (!emoji) return '';
  return Array.from(String(emoji).trim())
    .map((ch) => ch.codePointAt(0))
    .filter((cp) => cp !== undefined && cp !== 0xfe0f)
    .map((cp) => cp.toString(16))
    .join('-');
}

function getAppleEmojiUrl(emoji) {
  const code = emojiToCode(emoji);
  return AVAILABLE_CODES.has(code) ? `/emojis/${code}.png` : null;
}

const EMOJI_SPLIT_RE = /([\u{1F300}-\u{1FAFF}\u2300-\u27BF](?:\uFE0F|\u200D[\u{1F300}-\u{1FAFF}\u2300-\u27BF\uFE0F]+)*)/gu;

export const AppleEmoji = ({ emoji, className = 'w-5 h-5', alt }) => {
  const url = getAppleEmojiUrl(emoji);
  if (!url) {
    return (
      <span className={`inline-flex items-center justify-center leading-none select-none shrink-0 ${className}`}>
        {emoji}
      </span>
    );
  }
  return (
    <img
      src={url}
      alt={alt || emoji}
      draggable={false}
      loading="lazy"
      className={`inline-block object-contain select-none shrink-0 ${className}`}
    />
  );
};

export const EmojiText = ({ text, iconClassName = 'w-4 h-4 -mt-0.5 mr-1' }) => {
  if (typeof text !== 'string') return text;
  const parts = text.split(EMOJI_SPLIT_RE);
  return (
    <>
      {parts.map((part, idx) => {
        const url = getAppleEmojiUrl(part);
        if (url) {
          return <AppleEmoji key={idx} emoji={part} className={iconClassName} />;
        }
        return <React.Fragment key={idx}>{part}</React.Fragment>;
      })}
    </>
  );
};

export default AppleEmoji;
