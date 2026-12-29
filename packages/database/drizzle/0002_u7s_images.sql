CREATE TABLE `u7s_images` (
	`catalogue` text NOT NULL,
	`catalogue_number` text NOT NULL,
	`object_key` text NOT NULL,
	`registered_at` text DEFAULT (current_timestamp) NOT NULL,
	PRIMARY KEY(`catalogue`, `catalogue_number`)
);
