import { router, useLocalSearchParams } from 'expo-router';
import { Platform } from 'react-native';
import { useCallback, useEffect, useRef, useState } from 'react';
import { parseAudioWaveform } from '@/lib/library/audioWaveform';
import type {
  PickedAudioAsset,
  PickedImageAsset,
  PickedPdfAsset,
  PickedVideoAsset,
} from '@/lib/library/storage';

type AddControlItem =
  | 'note'
  | 'link'
  | 'book'
  | 'music'
  | 'movie'
  | 'tvshow'
  | 'game'
  | 'image'
  | 'pdf'
  | 'video'
  | 'audio'
  | 'all';

type AddControlAction = {
  item: AddControlItem;
  token?: string;
  imageAsset?: PickedImageAsset;
  imageAssets?: PickedImageAsset[];
  pdfAsset?: PickedPdfAsset;
};

export function useBoardCapture(sourceKey = 'local') {
  const previousSource = useRef(sourceKey);
  const {
    newNote,
    newLink,
    newBook,
    newMusic,
    newMovie,
    newTvShow,
    newGame,
    newEntertainment,
    newImageUri,
    newImageAssets,
    newImageFileName,
    newImageMimeType,
    newImageTimestamp,
    newPdfUri,
    newPdfFileName,
    newPdfTimestamp,
    newVideoUri,
    newVideoFileName,
    newVideoFileSize,
    newVideoTimestamp,
    newAudioUri,
    newAudioDuration,
    newAudioWaveform,
    newAudioTimestamp,
    controlAddItem,
    controlToken,
    folderKind,
    folderKey,
    addedOn,
    activityToken,
  } = useLocalSearchParams<{
    newNote?: string;
    newLink?: string;
    newBook?: string;
    newMusic?: string;
    newMovie?: string;
    newTvShow?: string;
    newGame?: string;
    newEntertainment?: string;
    newImageUri?: string;
    newImageAssets?: string;
    newImageFileName?: string;
    newImageMimeType?: string;
    newImageTimestamp?: string;
    newPdfUri?: string;
    newPdfFileName?: string;
    newPdfTimestamp?: string;
    newVideoUri?: string;
    newVideoFileName?: string;
    newVideoFileSize?: string;
    newVideoTimestamp?: string;
    newAudioUri?: string;
    newAudioDuration?: string;
    newAudioWaveform?: string;
    newAudioTimestamp?: string;
    controlAddItem?: AddControlItem;
    controlToken?: string;
    addedOn?: string;
    activityToken?: string;
    folderKind?: 'status' | 'tag';
    folderKey?: string;
  }>();
  const [isNoteDrawerOpen, setIsNoteDrawerOpen] = useState(false);
  const [isLinkModalOpen, setIsLinkModalOpen] = useState(false);
  const [isBookModalOpen, setIsBookModalOpen] = useState(false);
  const [isMusicModalOpen, setIsMusicModalOpen] = useState(false);
  const [isMovieModalOpen, setIsMovieModalOpen] = useState(false);
  const [isTvShowModalOpen, setIsTvShowModalOpen] = useState(false);
  const [isGameModalOpen, setIsGameModalOpen] = useState(false);
  const [isEntertainmentModalOpen, setIsEntertainmentModalOpen] = useState(false);
  const [isImageModalOpen, setIsImageModalOpen] = useState(false);
  const [pendingImage, setPendingImage] = useState<PickedImageAsset | null>(null);
  const [pendingImages, setPendingImages] = useState<PickedImageAsset[]>([]);
  const [isPdfModalOpen, setIsPdfModalOpen] = useState(false);
  const [pendingPdf, setPendingPdf] = useState<PickedPdfAsset | null>(null);
  const [isVideoModalOpen, setIsVideoModalOpen] = useState(false);
  const [pendingVideo, setPendingVideo] = useState<PickedVideoAsset | null>(null);
  const [isAudioModalOpen, setIsAudioModalOpen] = useState(false);
  const [pendingAudio, setPendingAudio] = useState<PickedAudioAsset | null>(null);
  const lastOpenedNoteRef = useRef<string | null>(null);
  const lastOpenedLinkRef = useRef<string | null>(null);
  const lastOpenedBookRef = useRef<string | null>(null);
  const lastOpenedMusicRef = useRef<string | null>(null);
  const lastOpenedMovieRef = useRef<string | null>(null);
  const lastOpenedTvShowRef = useRef<string | null>(null);
  const lastOpenedGameRef = useRef<string | null>(null);
  const lastOpenedEntertainmentRef = useRef<string | null>(null);
  const lastOpenedImageRef = useRef<string | null>(null);
  const lastOpenedPdfRef = useRef<string | null>(null);
  const lastOpenedVideoRef = useRef<string | null>(null);
  const lastOpenedAudioRef = useRef<string | null>(null);
  const lastOpenedControlRef = useRef<string | null>(null);

  const activeAddModalRef = useRef<Exclude<AddControlItem, 'all'> | null>(null);
  const queuedControlActionRef = useRef<AddControlAction | null>(null);

  const openControlAction = useCallback((action: AddControlAction) => {
    if (action.item === 'all') {
      activeAddModalRef.current = null;
      router.replace('/add');
      return;
    }

    activeAddModalRef.current = action.item;
    switch (action.item) {
      case 'note':
        setIsNoteDrawerOpen(true);
        break;
      case 'link':
        setIsLinkModalOpen(true);
        break;
      case 'book':
        setIsBookModalOpen(true);
        break;
      case 'music':
        setIsMusicModalOpen(true);
        break;
      case 'movie':
        setIsMovieModalOpen(true);
        break;
      case 'tvshow':
        setIsTvShowModalOpen(true);
        break;
      case 'game':
        setIsGameModalOpen(true);
        break;
      case 'image':
        if (!action.imageAsset && !action.imageAssets?.length) {
          activeAddModalRef.current = null;
          router.replace({
            pathname: '/add',
            params: {
              controlItem: 'image',
              controlToken: action.token ?? Date.now().toString(),
            },
          });
          break;
        }
        setPendingImages(action.imageAssets ?? (action.imageAsset ? [action.imageAsset] : []));
        setPendingImage(action.imageAsset ?? action.imageAssets?.[0] ?? null);
        setIsImageModalOpen(true);
        break;
      case 'pdf':
        if (!action.pdfAsset) {
          activeAddModalRef.current = null;
          router.replace({
            pathname: '/add',
            params: {
              controlItem: 'pdf',
              controlToken: action.token ?? Date.now().toString(),
            },
          });
          break;
        }
        setPendingPdf(action.pdfAsset ?? null);
        setIsPdfModalOpen(true);
        break;
      case 'video':
        activeAddModalRef.current = null;
        router.replace({
          pathname: '/add',
          params: {
            controlItem: 'video',
            controlToken: action.token ?? Date.now().toString(),
          },
        });
        break;
      case 'audio':
        activeAddModalRef.current = null;
        router.replace({
          pathname: '/add',
          params: {
            controlItem: 'audio',
            controlToken: action.token ?? Date.now().toString(),
          },
        });
        break;
    }
  }, []);

  const requestControlAction = useCallback(
    (action: AddControlAction) => {
      if (!activeAddModalRef.current) {
        openControlAction(action);
        return;
      }

      queuedControlActionRef.current = action;
      setIsNoteDrawerOpen(false);
      setIsLinkModalOpen(false);
      setIsBookModalOpen(false);
      setIsMusicModalOpen(false);
      setIsMovieModalOpen(false);
      setIsTvShowModalOpen(false);
      setIsGameModalOpen(false);
      setIsEntertainmentModalOpen(false);
      setIsImageModalOpen(false);
      setIsPdfModalOpen(false);
      setIsVideoModalOpen(false);
      setIsAudioModalOpen(false);
    },
    [openControlAction]
  );

  const handleAddModalDismiss = useCallback(() => {
    activeAddModalRef.current = null;
    const queuedAction = queuedControlActionRef.current;
    if (!queuedAction) return;

    queuedControlActionRef.current = null;
    openControlAction(queuedAction);
  }, [openControlAction]);

  useEffect(() => {
    if (
      Platform.OS === 'ios' ||
      previousSource.current !== sourceKey ||
      !queuedControlActionRef.current
    )
      return;
    if (
      isNoteDrawerOpen ||
      isLinkModalOpen ||
      isBookModalOpen ||
      isMusicModalOpen ||
      isMovieModalOpen ||
      isTvShowModalOpen ||
      isGameModalOpen ||
      isEntertainmentModalOpen ||
      isImageModalOpen ||
      isPdfModalOpen ||
      isVideoModalOpen ||
      isAudioModalOpen
    )
      return;
    handleAddModalDismiss();
  }, [
    isNoteDrawerOpen,
    isLinkModalOpen,
    isBookModalOpen,
    isMusicModalOpen,
    isMovieModalOpen,
    isTvShowModalOpen,
    isGameModalOpen,
    isEntertainmentModalOpen,
    isImageModalOpen,
    isPdfModalOpen,
    isVideoModalOpen,
    isAudioModalOpen,
    handleAddModalDismiss,
    sourceKey,
  ]);

  const closeAddModal = useCallback((item: Exclude<AddControlItem, 'all'>) => {
    if (!queuedControlActionRef.current) {
      activeAddModalRef.current = null;
    }

    switch (item) {
      case 'note':
        setIsNoteDrawerOpen(false);
        break;
      case 'link':
        setIsLinkModalOpen(false);
        break;
      case 'book':
        setIsBookModalOpen(false);
        break;
      case 'music':
        setIsMusicModalOpen(false);
        break;
      case 'movie':
        setIsMovieModalOpen(false);
        setIsTvShowModalOpen(false);
        break;
      case 'tvshow':
        setIsTvShowModalOpen(false);
        break;
      case 'game':
        setIsGameModalOpen(false);
        break;
      case 'image':
        setIsImageModalOpen(false);
        setPendingImage(null);
        setPendingImages([]);
        break;
      case 'pdf':
        setIsPdfModalOpen(false);
        setPendingPdf(null);
        break;
      case 'video':
        setIsVideoModalOpen(false);
        setPendingVideo(null);
        break;
      case 'audio':
        setIsAudioModalOpen(false);
        setPendingAudio(null);
        break;
    }
  }, []);

  useEffect(() => {
    if (previousSource.current === sourceKey) return;
    previousSource.current = sourceKey;
    activeAddModalRef.current = null;
    queuedControlActionRef.current = null;
    setIsNoteDrawerOpen(false);
    setIsLinkModalOpen(false);
    setIsBookModalOpen(false);
    setIsMusicModalOpen(false);
    setIsMovieModalOpen(false);
    setIsTvShowModalOpen(false);
    setIsGameModalOpen(false);
    setIsEntertainmentModalOpen(false);
    setIsImageModalOpen(false);
    setIsPdfModalOpen(false);
    setIsVideoModalOpen(false);
    setIsAudioModalOpen(false);
    setPendingImage(null);
    setPendingImages([]);
    setPendingPdf(null);
    setPendingVideo(null);
    setPendingAudio(null);
  }, [sourceKey]);

  useEffect(() => {
    const token = newAudioTimestamp || newAudioUri;
    if (!newAudioUri || !token || token === lastOpenedAudioRef.current) return;
    lastOpenedAudioRef.current = token;
    activeAddModalRef.current = 'audio';
    let waveform: number[] | undefined;
    try {
      waveform = parseAudioWaveform(newAudioWaveform ? JSON.parse(newAudioWaveform) : undefined);
    } catch {
      waveform = undefined;
    }
    setPendingAudio({
      uri: newAudioUri,
      durationMs: Number(newAudioDuration) || undefined,
      waveform,
    });
    setIsAudioModalOpen(true);
  }, [newAudioUri, newAudioDuration, newAudioWaveform, newAudioTimestamp]);

  useEffect(() => {
    if (!controlAddItem || !controlToken) return;
    const requestKey = `${controlAddItem}:${controlToken}`;
    if (requestKey === lastOpenedControlRef.current) return;
    lastOpenedControlRef.current = requestKey;
    requestControlAction({
      item: [
        'note',
        'link',
        'book',
        'music',
        'movie',
        'tvshow',
        'game',
        'image',
        'pdf',
        'video',
        'audio',
        'all',
      ].includes(controlAddItem)
        ? controlAddItem
        : 'all',
      token: controlToken,
    });
  }, [controlAddItem, controlToken, requestControlAction]);

  useEffect(() => {
    if (newNote && newNote !== lastOpenedNoteRef.current) {
      lastOpenedNoteRef.current = newNote;
      requestControlAction({ item: 'note' });
    }
  }, [newNote, requestControlAction]);

  useEffect(() => {
    if (newLink && newLink !== lastOpenedLinkRef.current) {
      lastOpenedLinkRef.current = newLink;
      requestControlAction({ item: 'link' });
    }
  }, [newLink, requestControlAction]);

  useEffect(() => {
    if (newBook && newBook !== lastOpenedBookRef.current) {
      lastOpenedBookRef.current = newBook;
      requestControlAction({ item: 'book' });
    }
  }, [newBook, requestControlAction]);

  useEffect(() => {
    if (newMusic && newMusic !== lastOpenedMusicRef.current) {
      lastOpenedMusicRef.current = newMusic;
      requestControlAction({ item: 'music' });
    }
  }, [newMusic, requestControlAction]);

  useEffect(() => {
    if (newMovie && newMovie !== lastOpenedMovieRef.current) {
      lastOpenedMovieRef.current = newMovie;
      requestControlAction({ item: 'movie' });
    }
  }, [newMovie, requestControlAction]);

  useEffect(() => {
    if (newTvShow && newTvShow !== lastOpenedTvShowRef.current) {
      lastOpenedTvShowRef.current = newTvShow;
      requestControlAction({ item: 'tvshow' });
    }
  }, [newTvShow, requestControlAction]);

  useEffect(() => {
    if (newGame && newGame !== lastOpenedGameRef.current) {
      lastOpenedGameRef.current = newGame;
      requestControlAction({ item: 'game' });
    }
  }, [newGame, requestControlAction]);

  useEffect(() => {
    if (newEntertainment && newEntertainment !== lastOpenedEntertainmentRef.current) {
      lastOpenedEntertainmentRef.current = newEntertainment;
      activeAddModalRef.current = 'book';
      setIsEntertainmentModalOpen(true);
    }
  }, [newEntertainment]);

  useEffect(() => {
    const pdfToken = newPdfTimestamp || newPdfUri;
    if (newPdfUri && pdfToken && pdfToken !== lastOpenedPdfRef.current) {
      lastOpenedPdfRef.current = pdfToken;
      requestControlAction({
        item: 'pdf',
        pdfAsset: { uri: newPdfUri, fileName: newPdfFileName },
      });
    }
  }, [newPdfUri, newPdfFileName, newPdfTimestamp, requestControlAction]);

  useEffect(() => {
    const parsedAssets = newImageAssets
      ? (() => {
          try {
            const value: unknown = JSON.parse(newImageAssets);
            return Array.isArray(value)
              ? value
                  .filter(
                    (asset): asset is PickedImageAsset =>
                      !!asset &&
                      typeof asset === 'object' &&
                      typeof asset.uri === 'string' &&
                      !!asset.uri.trim()
                  )
                  .map((asset) => ({
                    uri: asset.uri,
                    fileName: typeof asset.fileName === 'string' ? asset.fileName : undefined,
                    mimeType: typeof asset.mimeType === 'string' ? asset.mimeType : undefined,
                    assetId: typeof asset.assetId === 'string' ? asset.assetId : undefined,
                  }))
              : [];
          } catch {
            return [];
          }
        })()
      : [];
    const imageToken = newImageTimestamp || newImageUri || newImageAssets;
    if (parsedAssets.length > 0 && imageToken && imageToken !== lastOpenedImageRef.current) {
      lastOpenedImageRef.current = imageToken;
      requestControlAction({ item: 'image', imageAssets: parsedAssets.slice(0, 10) });
      return;
    }
    if (newImageUri && imageToken && imageToken !== lastOpenedImageRef.current) {
      lastOpenedImageRef.current = imageToken;
      requestControlAction({
        item: 'image',
        imageAsset: {
          uri: newImageUri,
          fileName: newImageFileName,
          mimeType: newImageMimeType,
        },
      });
    }
  }, [
    newImageUri,
    newImageAssets,
    newImageFileName,
    newImageMimeType,
    newImageTimestamp,
    requestControlAction,
  ]);

  useEffect(() => {
    const token = newVideoTimestamp || newVideoUri;
    if (!newVideoUri || !token || token === lastOpenedVideoRef.current) return;
    lastOpenedVideoRef.current = token;
    activeAddModalRef.current = 'video';
    setPendingVideo({
      uri: newVideoUri,
      fileName: newVideoFileName,
      fileSize: Number(newVideoFileSize) || undefined,
    });
    setIsVideoModalOpen(true);
  }, [newVideoUri, newVideoFileName, newVideoFileSize, newVideoTimestamp]);

  const closeEntertainment = useCallback(() => {
    if (!queuedControlActionRef.current) activeAddModalRef.current = null;
    setIsEntertainmentModalOpen(false);
  }, []);
  return {
    isNoteDrawerOpen,
    isLinkModalOpen,
    isBookModalOpen,
    isMusicModalOpen,
    isMovieModalOpen,
    isTvShowModalOpen,
    isGameModalOpen,
    isEntertainmentModalOpen,
    isImageModalOpen,
    pendingImage,
    pendingImages,
    isPdfModalOpen,
    pendingPdf,
    isVideoModalOpen,
    pendingVideo,
    isAudioModalOpen,
    pendingAudio,
    closeAddModal,
    handleAddModalDismiss,
    closeEntertainment,
    folderKind,
    folderKey,
    addedOn,
    activityToken,
  };
}
