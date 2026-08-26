-- Add columns for category verification to protocols table
ALTER TABLE protocols
  ADD COLUMN IF NOT EXISTS driven_category          text,
  ADD COLUMN IF NOT EXISTS category_check_passed    boolean,
  ADD COLUMN IF NOT EXISTS license_categories_detail jsonb,
  ADD COLUMN IF NOT EXISTS is_violation             boolean NOT NULL DEFAULT false;

COMMENT ON COLUMN protocols.driven_category           IS 'Category the controlled person was actually driving (e.g. B, C1)';
COMMENT ON COLUMN protocols.category_check_passed     IS 'TRUE if driven_category was present on the scanned license, FALSE if not, NULL if check not performed';
COMMENT ON COLUMN protocols.license_categories_detail IS 'Array of {code, examDate, expiryDate, restrictions} from field 9/10/11/12 of the driver''s license';
COMMENT ON COLUMN protocols.is_violation              IS 'TRUE when person drove a category they are not licensed for';
