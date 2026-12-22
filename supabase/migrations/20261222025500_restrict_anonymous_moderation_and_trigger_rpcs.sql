REVOKE EXECUTE ON FUNCTION public.award_points_after_community_approval() FROM PUBLIC, anon, authenticated;

REVOKE EXECUTE ON FUNCTION public.moderate_community_post(uuid, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.moderate_community_post(uuid, text) TO authenticated;

REVOKE EXECUTE ON FUNCTION public.moderate_establishment_review(uuid, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.moderate_establishment_review(uuid, text) TO authenticated;

REVOKE EXECUTE ON FUNCTION public.moderate_product_review(uuid, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.moderate_product_review(uuid, text) TO authenticated;
