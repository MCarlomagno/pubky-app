export interface UserStatsProps {
  /** Display follower count instead of activity columns when provided. */
  followers?: number;
  /** Number of tags the user has received */
  tags: number;
  /** Number of posts the user has published */
  posts: number;
}
