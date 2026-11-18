import { useEffect } from 'react';
import { setSeo, SeoMeta } from '../utils/seo';

export const usePageMeta = (meta: SeoMeta): void => {
  useEffect(() => {
    setSeo(meta);
    return () => {
      setSeo({});
    };
  }, [
    meta.title,
    meta.description,
    meta.path,
    meta.type,
    meta.image,
    JSON.stringify(meta.jsonLd),
  ]);
};