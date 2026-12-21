export const projects = [
  {
    id: 'ciravo',
    title: 'Ciravo',
    category: 'Campus discovery',
    status: 'Under development',
    tagline: 'Find an event and meet the people going',
    description:
      'A friend and I are building Ciravo to help students find their way into campus life. Explore nearby events on a map, join communities, and meet people going to the same event.',
    tags: ['React', 'Supabase', 'PostgreSQL'],
    href: 'https://ciravo.app',
    action: 'Visit Ciravo',
    scenes: [
      ['paired.webp', 'Ciravo Circle in light mode, showing event attendees and messages'],
      ['events.webp', 'People going to the same event on Ciravo'],
      ['connections.webp', 'Recent conversations in Ciravo Messages'],
    ],
  },
  {
    id: 'cutpilot',
    title: 'CutPilot',
    category: 'Creative tools',
    tagline: 'A first cut from raw footage',
    description:
      'CutPilot trims raw footage and joins the clips into a rough cut that editors can preview and download.',
    tags: ['React', 'FastAPI', 'Python', 'FFmpeg'],
    href: 'https://github.com/EricxLuo/cutpilot',
    devpost: 'https://devpost.com/software/cutpilot',
    demo: 'KEsxyBuzYfA',
    scenes: [['cutpilot.jpg', 'Frame from the CutPilot demo']],
  },
  {
    id: 'medivision',
    title: 'MediVision',
    category: 'Medication planning',
    tagline: 'One schedule from two sets of instructions',
    description:
      'MediVision combines instructions from discharge summaries and prescription labels into a daily medication schedule you can print.',
    tags: ['React', 'TypeScript'],
    href: 'https://github.com/EricxLuo/MediVision',
    demo: 'S8nmoNMzqTs',
    scenes: [['medivision.jpg', 'Frame from the MediVision demo']],
  },
  {
    id: 'analyzer',
    title: 'Face & Image Analyzer',
    category: 'Image processing',
    tagline: 'Image analysis straight from the browser',
    description:
      'Upload a photo or take one with your webcam to see image labels and facial details in the browser.',
    tags: ['AWS S3', 'Lambda', 'API Gateway'],
    href: 'https://github.com/EricxLuo/facial-image-analyzer',
    scenes: [['vision.webp', 'Abstract field of image samples']],
  },
]
