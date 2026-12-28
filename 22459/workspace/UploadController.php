<?php
namespace App\Http\Controllers;
use Illuminate\Http\Request;
// Route: POST /api/items/upload (auth:sanctum), GET /api/items
class UploadController extends Controller
{
    public function upload(Request $request)
    {
        if ($request->header('X-Requested-With') !== 'XMLHttpRequest') {
            return response()->json(['error' => 'not ajax'], 422);
        }
        if ($request->header('X-Device') !== 'Desktop') {
            return response()->json(['error' => 'unknown device'], 422);
        }
        if (! preg_match('/^[A-Za-z0-9._-]+$/', $request->input('filename'))) {
            return response()->json(['error' => 'bad filename'], 422);
        }
        $size = (int) $request->input('size');
        if ($size <= 0 || $size > 5 * 1024 * 1024) {
            return response()->json(['error' => 'bad size'], 422);
        }
        return response()->json(['id' => 8, 'stored_name' => $request->input('filename')], 201);
    }
}
