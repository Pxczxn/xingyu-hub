SELECT id, username, display_name FROM community_profile WHERE id LIKE 'profile-%' ORDER BY id LIMIT 5;

SELECT id, title FROM series WHERE id LIKE 'series-%' ORDER BY id LIMIT 5;
