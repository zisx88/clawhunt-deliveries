<?php
namespace App\Http\Controllers;
use Illuminate\Http\Request;
// Route: POST /api/items/upload (auth:sanctum), GET /api/items
class UploadController extends Controller
{
    public function upload(Request $request)
    {
        $device = strtolower((string) $request->header('X-Device', ''));
        if (! in_array($device, ['desktop', 'mobile', 'tablet'], true)) {
            return response()->json(['error' => 'unknown device'], 422);
        }
        $safe = preg_replace('/[^A-Za-z0-9._-]+/', '_', $request->input('filename'));
        if (! preg_match('/\.(png|jpe?g|pdf)$/i', $safe)) {
            return response()->json(['error' => 'bad type'], 422);
        }
        $size = (int) $request->input('size');
        if ($size <= 0 || $size > 5 * 1024 * 1024) {
            return response()->json(['error' => 'bad size'], 422);
        }
        return response()->json(['id' => 8, 'stored_name' => $safe], 201);
    }
}
